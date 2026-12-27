-- =====================================================================
-- Hardening after review (18.12):
--   1. shopping_items RLS: no client UPDATE; insert only your own open item
--      (with a category of this apartment); delete only your own open item.
--      Marking items bought happens only in complete_shopping().
--   2. notifications: clients may update read_at only (not payload, kind, ...).
--   3. update_request(): only new -> in_progress | handled, in_progress -> handled;
--      the row is locked while it is checked.
--   4. Fixed bills (US-9): only the bill's responsible partner enters the amount,
--      at most once per bill per month (unique index + a clear error).
--      add_expense() enforces the same rules, since clients can call it directly
--      with fixed_bill_id.
--   5. complete_shopping(): rejects an empty item list and locks the items
--      before checking that they are still open.
-- The RAISE messages here are mapped to translated text in src/domain/serverErrors.ts.
-- Identical in neon/migrations/ and supabase/migrations/ (nothing here differs between the two).
-- =====================================================================

-- 1. Shopping list RLS -------------------------------------------------

drop policy if exists shopping_rw on public.shopping_items;
drop policy if exists shopping_select on public.shopping_items;
drop policy if exists shopping_insert on public.shopping_items;
drop policy if exists shopping_delete on public.shopping_items;

create policy shopping_select on public.shopping_items for select
  using (is_partner(apartment_id));

create policy shopping_insert on public.shopping_items for insert
  with check (is_partner(apartment_id) and added_by = auth.uid() and status = 'open'
              and expense_id is null and bought_at is null
              and (category_id is null or exists (select 1 from public.shared_categories c
                    where c.id = category_id and c.apartment_id = shopping_items.apartment_id)));

create policy shopping_delete on public.shopping_items for delete
  using (is_partner(apartment_id) and added_by = auth.uid() and status = 'open');

-- 2. Notifications: only read_at is writable by clients -------------------

revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- 3. Landlord request status transitions (US-26) -------------------------

create or replace function public.update_request(req uuid, new_status text, new_visit_at timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
declare r maintenance_requests;
begin
  select * into r from maintenance_requests where id = req for update;
  if r.id is null or not is_landlord(r.apartment_id) then raise exception 'Only the landlord can update a request'; end if;
  if r.status = 'handled' then raise exception 'A handled request is closed'; end if;
  if new_status is distinct from r.status and not (
       (r.status = 'new' and new_status in ('in_progress', 'handled'))
    or (r.status = 'in_progress' and new_status = 'handled')) then
    raise exception 'Invalid status change: % -> %', r.status, new_status;
  end if;
  update maintenance_requests
  set status = new_status, visit_at = coalesce(new_visit_at, visit_at),
      closed_at = case when new_status = 'handled' then now() end
  where id = req;
  perform notify_users(active_partner_ids(r.apartment_id), r.apartment_id, 'request_updated',
                       jsonb_build_object('request_id', req, 'status', new_status));
end $$;

-- 4. Fixed bills: responsible partner only, once per month -------------------

-- Fails if the database already holds two amounts for the same bill and month:
-- remove the extra expense first.
create unique index if not exists expenses_one_amount_per_bill_month
  on public.expenses (fixed_bill_id, bill_month) where fixed_bill_id is not null;

-- Same as the init version, plus the fixed-bill rules (a client can call add_expense
-- directly, so add_bill_amount alone is not enough).
create or replace function public.add_expense(
  apt uuid, description text, amount_minor bigint, kind text, share_mode text,
  participant_ids uuid[] default null, category_id uuid default null,
  payer_id uuid default null, fixed_bill_id uuid default null, bill_month date default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  exp uuid;
  mode text := share_mode;
  payer uuid := coalesce(payer_id, auth.uid());
  participants uuid[];
begin
  if not is_partner(apt) then raise exception 'Not a partner in this apartment'; end if;
  if not payer = any (active_partner_ids(apt)) then raise exception 'Payer is not a partner'; end if;
  if category_id is not null then
    if not exists (select 1 from shared_categories c where c.id = category_id and c.apartment_id = apt) then
      raise exception 'Unknown category';
    end if;
    mode := 'all';
  end if;

  if fixed_bill_id is not null then
    if not exists (select 1 from fixed_bills f where f.id = add_expense.fixed_bill_id and f.apartment_id = apt) then
      raise exception 'This bill does not belong to this apartment';
    end if;
    if not exists (select 1 from fixed_bills f where f.id = add_expense.fixed_bill_id
                   and f.responsible_id = auth.uid()) then
      raise exception 'Only the responsible partner can enter this bill';
    end if;
    if bill_month is null then raise exception 'A bill amount needs a month'; end if;
    bill_month := date_trunc('month', bill_month)::date;
    if exists (select 1 from expenses e where e.fixed_bill_id = add_expense.fixed_bill_id
               and e.bill_month = add_expense.bill_month) then
      raise exception 'This bill already has an amount for this month';
    end if;
  end if;

  participants := case mode
    when 'all' then active_partner_ids(apt)
    when 'selected' then participant_ids
    when 'opt_in' then array[payer]
  end;
  if mode = 'selected' and exists (select 1 from unnest(participants) p where not p = any (active_partner_ids(apt))) then
    raise exception 'Every participant must be a partner';
  end if;

  begin
    insert into expenses (apartment_id, payer_id, description, amount_minor, kind, share_mode,
                          category_id, fixed_bill_id, bill_month, created_by)
    values (apt, payer, description, amount_minor, kind, mode, category_id, fixed_bill_id, bill_month, auth.uid())
    returning id into exp;
  exception when unique_violation then
    -- Two partners saving the same bill at the same moment: the index catches the second.
    raise exception 'This bill already has an amount for this month';
  end;

  perform rewrite_shares(exp, participants);
  return exp;
end $$;

-- US-9: the responsible partner enters this month's amount for a fixed bill.
create or replace function public.add_bill_amount(bill uuid, amount_minor bigint, month date)
returns uuid language plpgsql security definer set search_path = public as $$
declare b fixed_bills;
begin
  select * into b from fixed_bills where id = bill;
  if b.id is null or not is_partner(b.apartment_id) then raise exception 'Not allowed'; end if;
  if b.responsible_id <> auth.uid() then raise exception 'Only the responsible partner can enter this bill'; end if;
  -- add_expense checks the month again (and the unique index backs it up).
  return add_expense(b.apartment_id, b.name, amount_minor, 'bill', 'all',
                     payer_id => b.responsible_id, fixed_bill_id => b.id,
                     bill_month => date_trunc('month', month)::date);
end $$;

-- 5. complete_shopping: non-empty, and lock the items first -----------------

create or replace function public.complete_shopping(apt uuid, item_ids uuid[], total_minor bigint,
                                                    share_mode text, description text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  exp uuid;
  all_shared boolean;
begin
  if not is_partner(apt) then raise exception 'Not a partner in this apartment'; end if;
  if coalesce(cardinality(item_ids), 0) = 0 then raise exception 'Choose at least one item'; end if;
  -- Lock the rows so two partners can't both buy the same item.
  perform 1 from shopping_items where id = any (item_ids) and apartment_id = apt for update;
  if exists (select 1 from unnest(item_ids) i where not exists
             (select 1 from shopping_items s where s.id = i and s.apartment_id = apt and s.status = 'open')) then
    raise exception 'Some items are not open items of this apartment';
  end if;
  -- Items that are all in shared categories are always split between everyone.
  select bool_and(category_id is not null) into all_shared from shopping_items where id = any (item_ids);

  exp := add_expense(apt, coalesce(description, 'קניות'), total_minor, 'purchase',
                     case when all_shared then 'all' else share_mode end);
  update shopping_items set status = 'bought', bought_at = now(), expense_id = exp where id = any (item_ids);
  return exp;
end $$;
