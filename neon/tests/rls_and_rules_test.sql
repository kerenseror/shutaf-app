-- Shutaf on Neon: permission and business-rule tests (same cases as
-- supabase/tests/rls_and_rules_test.sql). One DO block so it can run through
-- any client, including the Neon MCP run_sql tool. On success it ends with
-- RAISE EXCEPTION 'ALL TESTS PASSED', which also rolls everything back,
-- so the database is left untouched. Any other error message is a failure.
do $test$
declare
  apt uuid; apt2 uuid; snack uuid; ev uuid; ev2 uuid; req uuid;
  req2 uuid; item uuid; item2 uuid; cat uuid; cat2 uuid; bill uuid;
  code text; lcode text;
  ua uuid := '00000000-0000-0000-0000-00000000000a';
  ub uuid := '00000000-0000-0000-0000-00000000000b';
  uc uuid := '00000000-0000-0000-0000-00000000000c';
  ud uuid := '00000000-0000-0000-0000-00000000000d';
  ue uuid := '00000000-0000-0000-0000-00000000000e';
  n bigint;
begin
  -- Test users in Neon Auth's user table (rolled back at the end).
  insert into neon_auth."user" (id, name, email, "emailVerified") values
    (ua, 'A', 'a@test.invalid', true), (ub, 'B', 'b@test.invalid', true), (uc, 'C', 'c@test.invalid', true),
    (ud, 'D', 'd@test.invalid', true), (ue, 'L', 'l@test.invalid', true);


  -- helper: act as a signed-in user through the Data API's role + JWT claims
  create or replace function pg_temp.as_user(u uuid) returns void language sql as $f$
    select set_config('request.jwt.claims', json_build_object('sub', u)::text, true),
           set_config('role', 'authenticated', true)
  $f$;
  create or replace function pg_temp.as_owner() returns void language sql as $f$
    select set_config('role', 'none', true), set_config('request.jwt.claims', '{}', true)
  $f$;

  -- A opens the apartment; B, C and the landlord join; D has another apartment.
  perform pg_temp.as_user(ua); apt := create_apartment('הדירה ברחביה'); perform pg_temp.as_owner();
  select invite_code, lower(landlord_invite_code) into code, lcode from apartments where id = apt;
  perform pg_temp.as_user(ub); perform join_apartment(code); perform pg_temp.as_owner();
  perform pg_temp.as_user(uc); perform join_apartment(code); perform pg_temp.as_owner();
  perform pg_temp.as_user(ue); perform join_apartment(lcode); perform pg_temp.as_owner();
  perform pg_temp.as_user(ud); apt2 := create_apartment('דירה אחרת'); perform pg_temp.as_owner();
  assert (select count(*) from memberships where apartment_id = apt and role = 'partner') = 3, 'three partners';
  assert (select role from memberships where user_id = ue) = 'landlord', 'landlord joined with landlord code';
  assert (select count(*) from profiles where id in (ua, ub, uc, ud, ue)) = 5, 'profiles created by ensure_profile()';

  -- Spec example: pizza 150 (A), groceries 200 (B), plumber 350 (C), shared by all.
  perform pg_temp.as_user(ua); perform add_expense(apt, 'פיצה', 15000, 'spontaneous', 'all');
  perform pg_temp.as_user(ub); perform add_expense(apt, 'קנייה בסופר', 20000, 'purchase', 'all');
  perform pg_temp.as_user(uc); perform add_expense(apt, 'אינסטלטור', 35000, 'spontaneous', 'all');
  perform pg_temp.as_user(ua);
  assert (select amount_minor from pair_balances where debtor = ua and creditor = ub) = 1667, 'A owes B 16.67';
  assert (select amount_minor from pair_balances where debtor = ua and creditor = uc) = 6667, 'A owes C 66.67';
  assert (select amount_minor from pair_balances where debtor = ub and creditor = uc) = 5001, 'B owes C 50.01';

  -- Partial payment on the overall balance goes to the oldest debt first.
  perform record_payment(apt, uc, 6000);
  assert (select amount_minor from pair_balances where debtor = ua and creditor = uc) = 667, 'A now owes C 6.67';
  perform pg_temp.as_owner();
  assert (select a.amount_minor from payment_allocations a join expense_shares s on s.id = a.share_id
          join expenses e on e.id = s.expense_id where e.description = 'אינסטלטור') = 6000, 'allocated to the plumber debt';

  -- Opt-in purchase: buyer only, B joins (recalculated + buyer notified), B leaves.
  perform pg_temp.as_user(ua); snack := add_expense(apt, 'חטיפים', 3000, 'purchase', 'opt_in');
  perform pg_temp.as_user(ub); perform set_expense_participation(snack, true); perform pg_temp.as_owner();
  assert (select array_agg(share_minor order by user_id) from expense_shares where expense_id = snack) = '{1500,1500}', 'split after join';
  assert exists (select 1 from notifications where user_id = ua and kind = 'expense_split_changed'), 'buyer notified';
  perform pg_temp.as_user(ub); perform set_expense_participation(snack, false); perform pg_temp.as_owner();
  assert (select array_agg(share_minor) from expense_shares where expense_id = snack) = '{3000}', 'split after leave';

  -- RLS: the landlord sees no money; a partner of another apartment sees nothing.
  perform pg_temp.as_user(ue);
  assert (select count(*) from expenses) = 0, 'landlord sees no expenses';
  assert (select count(*) from payments) = 0, 'landlord sees no payments';
  assert (select count(*) from pair_balances) = 0, 'landlord sees no balances';
  assert (select count(*) from apartments) = 1, 'landlord sees their apartment';
  perform pg_temp.as_user(ud);
  assert (select count(*) from expenses) = 0, 'D sees no expenses of apt 1';
  assert (select count(*) from apartments) = 1, 'D sees only their own apartment';
  begin
    perform add_expense(apt, 'hack', 100, 'spontaneous', 'all');
    raise exception 'D should not add expenses';
  exception when raise_exception then
    if sqlerrm = 'D should not add expenses' then raise; end if;
  end;

  -- RLS: clients can't write money tables directly.
  perform pg_temp.as_user(ua);
  begin
    insert into payments (apartment_id, from_id, to_id, amount_minor) values (apt, ub, ua, 999999);
    raise exception 'direct insert should fail';
  exception when insufficient_privilege then null;
  end;

  -- Landlord requests: partner opens, landlord notified and answers, "handled" is final.
  perform pg_temp.as_user(ub);
  insert into maintenance_requests (apartment_id, category, urgency, description)
  values (apt, 'plumbing', 'urgent', 'הכיור דולף') returning id into req;
  perform pg_temp.as_owner();
  assert exists (select 1 from notifications where user_id = ue and kind = 'request_created'), 'landlord notified';
  perform pg_temp.as_user(ue);
  perform update_request(req, 'in_progress', now() + interval '1 day');
  insert into request_messages (request_id, body) values (req, 'אינסטלטור יגיע מחר');
  perform update_request(req, 'handled');
  begin
    perform update_request(req, 'in_progress');
    raise exception 'reopen should fail';
  exception when raise_exception then
    if sqlerrm = 'reopen should fail' then raise; end if;
  end;
  perform pg_temp.as_user(ua);
  assert (select status from maintenance_requests where id = req) = 'handled', 'partner sees status';

  -- Calendar: overlap blocked, rejection needs a reason, all approvals -> approved.
  perform pg_temp.as_user(ua);
  ev := request_event(apt, 'party', now() + interval '3 days', now() + interval '3 days 4 hours');
  perform pg_temp.as_user(ub);
  begin
    perform request_event(apt, 'guests', now() + interval '3 days 1 hour', now() + interval '3 days 2 hours');
    raise exception 'overlap should fail';
  exception when exclusion_violation then null;
  end;
  begin
    perform respond_event(ev, 'reject');
    raise exception 'reject without reason should fail';
  exception when check_violation then null;
  end;
  perform respond_event(ev, 'approve');
  perform pg_temp.as_user(uc); perform respond_event(ev, 'approve'); perform pg_temp.as_owner();
  assert (select status from events where id = ev) = 'approved', 'approved by all';

  -- Silence counts as approval once the deadline passes.
  perform pg_temp.as_user(ub);
  ev2 := request_event(apt, 'guests', now() + interval '5 days', now() + interval '5 days 2 hours');
  perform pg_temp.as_owner();
  update events set decision_deadline = now() - interval '1 minute' where id = ev2;
  perform process_event_deadlines();
  assert (select status from events where id = ev2) = 'approved', 'silence = approval';

  -- Leaving: blocked while responsible for a fixed bill; afterwards you still see your own debts.
  perform pg_temp.as_user(ub);
  insert into fixed_bills (apartment_id, name, responsible_id, reminder_day) values (apt, 'חשמל', ub, 10);
  begin
    perform leave_apartment(apt);
    raise exception 'leaving with a bill should fail';
  exception when raise_exception then
    if sqlerrm = 'leaving with a bill should fail' then raise; end if;
  end;
  update fixed_bills set responsible_id = ua where apartment_id = apt;
  perform leave_apartment(apt);
  assert (select count(*) from expenses) = 3, 'B still sees the 3 expenses they share in';
  assert (select count(*) from events) = 0, 'B no longer sees apartment data';
  perform record_payment(apt, uc, 5001);
  perform pg_temp.as_owner();

  -- Hardening (20261218000100). From here on the partners are A and C; B has left.

  -- 1. Shopping RLS: insert only your own open item; no client updates; delete only your own open item.
  perform pg_temp.as_user(ud);
  insert into shared_categories (apartment_id, name) values (apt2, 'של דירה אחרת') returning id into cat2;
  perform pg_temp.as_user(ua);
  insert into shared_categories (apartment_id, name) values (apt, 'נייר טואלט') returning id into cat;
  insert into shopping_items (apartment_id, name, category_id) values (apt, 'נייר טואלט', cat) returning id into item;
  begin
    insert into shopping_items (apartment_id, name, added_by) values (apt, 'בשם אחר', uc);
    raise exception 'insert as someone else should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into shopping_items (apartment_id, name, status) values (apt, 'כבר נקנה', 'bought');
    raise exception 'insert as bought should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into shopping_items (apartment_id, name, expense_id) values (apt, 'מקושר', snack);
    raise exception 'insert linked to an expense should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into shopping_items (apartment_id, name, category_id) values (apt, 'קטגוריה זרה', cat2);
    raise exception 'insert with another apartment''s category should fail';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.as_user(uc);
  update shopping_items set status = 'bought', bought_at = now() where id = item;
  update shopping_items set name = 'שונה' where id = item;
  delete from shopping_items where id = item;
  perform pg_temp.as_owner();
  assert (select status = 'open' and name = 'נייר טואלט' from shopping_items where id = item),
    'a partner cannot update or delete someone else''s item';
  perform pg_temp.as_user(ue);
  assert (select count(*) from shopping_items) = 0, 'landlord sees no shopping items';
  perform pg_temp.as_user(ua);
  update shopping_items set status = 'bought' where id = item;
  perform pg_temp.as_owner();
  assert (select status from shopping_items where id = item) = 'open', 'not even the author can mark bought directly';
  perform pg_temp.as_user(ua);
  delete from shopping_items where id = item;
  perform pg_temp.as_owner();
  assert not exists (select 1 from shopping_items where id = item), 'the author deletes their own open item';

  -- 2. Notifications: only read_at is writable.
  perform pg_temp.as_user(ua);
  update notifications set read_at = now() where user_id = ua;
  assert (select count(*) from notifications where read_at is null) = 0, 'A marked their notifications read';
  begin
    update notifications set payload = '{"x": 1}' where user_id = ua;
    raise exception 'updating a notification payload should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    update notifications set kind = 'fake' where user_id = ua;
    raise exception 'updating a notification kind should fail';
  exception when insufficient_privilege then null;
  end;

  -- 3. update_request: new -> in_progress | handled, in_progress -> handled, nothing back.
  perform pg_temp.as_user(uc);
  insert into maintenance_requests (apartment_id, category, urgency, description)
  values (apt, 'electricity', 'normal', 'שקע שרוף') returning id into req2;
  begin
    perform update_request(req2, 'in_progress');
    raise exception 'a partner should not update a request';
  exception when raise_exception then
    if sqlerrm not like 'Only the landlord%' then raise; end if;
  end;
  perform pg_temp.as_user(ue);
  begin
    perform update_request(req2, 'bogus');
    raise exception 'an unknown status should fail';
  exception when raise_exception then
    if sqlerrm not like 'Invalid status change%' then raise; end if;
  end;
  perform update_request(req2, 'new', now() + interval '2 days');      -- visit time only
  assert (select status = 'new' and visit_at is not null from maintenance_requests where id = req2), 'visit time set';
  perform update_request(req2, 'in_progress');
  begin
    perform update_request(req2, 'new');
    raise exception 'in_progress -> new should fail';
  exception when raise_exception then
    if sqlerrm not like 'Invalid status change: in_progress -> new' then raise; end if;
  end;
  perform update_request(req2, 'handled');
  assert (select status = 'handled' and closed_at is not null from maintenance_requests where id = req2), 'handled closes';

  -- 4. Fixed bills: only the responsible partner (A since B left), once per month.
  perform pg_temp.as_owner();
  select id into bill from fixed_bills where apartment_id = apt and name = 'חשמל';
  perform pg_temp.as_user(uc);
  begin
    perform add_bill_amount(bill, 30000, date '2026-12-05');
    raise exception 'only the responsible partner enters a bill';
  exception when raise_exception then
    if sqlerrm not like 'Only the responsible partner%' then raise; end if;
  end;
  begin
    perform add_expense(apt, 'חשמל', 30000, 'bill', 'all', fixed_bill_id => bill, bill_month => date '2026-12-01');
    raise exception 'add_expense must apply the bill rules too';
  exception when raise_exception then
    if sqlerrm not like 'Only the responsible partner%' then raise; end if;
  end;
  perform pg_temp.as_user(ud);
  begin
    perform add_bill_amount(bill, 30000, date '2026-12-05');
    raise exception 'an outsider cannot enter a bill';
  exception when raise_exception then
    if sqlerrm <> 'Not allowed' then raise; end if;
  end;
  perform pg_temp.as_user(ua);
  perform add_bill_amount(bill, 30000, date '2026-12-05');
  begin
    perform add_bill_amount(bill, 31000, date '2026-12-20');
    raise exception 'a second amount in the same month should fail';
  exception when raise_exception then
    if sqlerrm <> 'This bill already has an amount for this month' then raise; end if;
  end;
  begin
    perform add_expense(apt, 'חשמל', 31000, 'bill', 'all', fixed_bill_id => bill, bill_month => date '2026-12-31');
    raise exception 'add_expense: a second amount in the same month should fail';
  exception when raise_exception then
    if sqlerrm <> 'This bill already has an amount for this month' then raise; end if;
  end;
  perform add_bill_amount(bill, 29000, date '2027-01-03');
  perform pg_temp.as_owner();
  assert (select array_agg(bill_month order by bill_month) from expenses where fixed_bill_id = bill)
         = array[date '2026-12-01', date '2027-01-01'], 'one amount per month, months normalized';
  begin
    insert into expenses (apartment_id, payer_id, description, amount_minor, kind, share_mode, fixed_bill_id, bill_month, created_by)
    values (apt, ua, 'כפול', 100, 'bill', 'all', bill, date '2026-12-01', ua);
    raise exception 'the unique index should block a duplicate month';
  exception when unique_violation then null;
  end;

  -- 5. complete_shopping: no empty list; items are locked before the "still open" check.
  perform pg_temp.as_user(ua);
  begin
    perform complete_shopping(apt, '{}', 1000, 'all');
    raise exception 'an empty shopping list should fail';
  exception when raise_exception then
    if sqlerrm <> 'Choose at least one item' then raise; end if;
  end;
  begin
    perform complete_shopping(apt, null, 1000, 'all');
    raise exception 'a null shopping list should fail';
  exception when raise_exception then
    if sqlerrm <> 'Choose at least one item' then raise; end if;
  end;
  insert into shopping_items (apartment_id, name) values (apt, 'חלב') returning id into item2;
  perform complete_shopping(apt, array[item2], 1200, 'opt_in');
  begin
    perform complete_shopping(apt, array[item2], 1200, 'opt_in');
    raise exception 'buying the same item twice should fail';
  exception when raise_exception then
    if sqlerrm <> 'Some items are not open items of this apartment' then raise; end if;
  end;
  perform pg_temp.as_owner();
  assert (select status = 'bought' and expense_id is not null from shopping_items where id = item2), 'item bought';
  assert pg_get_functiondef('public.complete_shopping(uuid, uuid[], bigint, text, text)'::regprocedure) ilike '%for update%',
    'complete_shopping locks the items';
  assert pg_get_functiondef('public.update_request(uuid, text, timestamptz)'::regprocedure) ilike '%for update%',
    'update_request locks the request';

  -- ai-chat rate limit (20261218000000): app roles get nothing in ai_private.
  if to_regclass('ai_private.rate_limits') is not null then
    assert not has_schema_privilege('authenticated', 'ai_private', 'usage'), 'authenticated has no access to ai_private';
    assert not has_table_privilege('authenticated', 'ai_private.rate_limits', 'select,insert,update,delete'),
      'authenticated cannot touch rate limits';
  end if;

  raise exception 'ALL TESTS PASSED';
end
$test$;
