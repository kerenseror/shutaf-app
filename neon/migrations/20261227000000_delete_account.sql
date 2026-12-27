-- App Store guideline 5.1.1(v): people who can open an account in the app must be able
-- to delete it from inside the app ("More" > "Delete account").
--
-- What deleting does:
--   * the sign-in is gone: passwords, Google links and sessions are deleted, and the
--     Neon Auth user is scrubbed (no name, no e-mail) and banned, so nobody can sign in as it
--   * personal data is gone: profile name, phone and photo, notifications, push tokens,
--     the landlord's contact list
--   * the person leaves every apartment; their active fixed bills move to the partner who
--     joined first (or stop, if nobody is left); their pending event requests are cancelled
--
-- What stays: expenses, payments, requests and messages the person shared with others.
-- They belong to the apartment's shared records (the others' balances depend on them),
-- and now show as "משתמש/ת שנמחק/ה" instead of a name.
--
-- The neon_auth row itself is kept (scrubbed), because those shared records point to it.

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  m record;
  heir uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;

  -- Leave every apartment. Fixed bills go to the partner who joined first.
  for m in select apartment_id from memberships where user_id = me and left_at is null loop
    select user_id into heir from memberships
      where apartment_id = m.apartment_id and user_id <> me and role = 'partner' and left_at is null
      order by joined_at limit 1;
    if heir is null then
      update fixed_bills set active = false where apartment_id = m.apartment_id and responsible_id = me;
    else
      update fixed_bills set responsible_id = heir where apartment_id = m.apartment_id and responsible_id = me;
    end if;
  end loop;
  update memberships set left_at = now() where user_id = me and left_at is null;
  update events set status = 'cancelled' where requester_id = me and status = 'pending';

  -- Personal data.
  update profiles set display_name = 'משתמש/ת שנמחק/ה', phone = null, avatar_url = null where id = me;
  delete from notifications where user_id = me;
  delete from push_tokens where user_id = me;
  delete from landlord_contacts where landlord_id = me;

  -- The sign-in (Neon Auth).
  delete from neon_auth.session where "userId" = me;
  delete from neon_auth.account where "userId" = me;
  update neon_auth."user"
    set name = '', email = 'deleted-' || me || '@deleted.invalid', image = null,
        "emailVerified" = false, banned = true, "banReason" = 'account deleted', "updatedAt" = now()
    where id = me;
end $$;

revoke execute on function public.delete_my_account() from public, anonymous;
grant execute on function public.delete_my_account() to authenticated;
