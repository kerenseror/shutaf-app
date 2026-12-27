-- Tests for delete_my_account() (neon/migrations/20261227000000_delete_account.sql).
-- One DO block that ends with RAISE EXCEPTION 'ALL TESTS PASSED', so everything is rolled
-- back. Runs as the owner with the JWT claims set (auth.uid() reads them), which also
-- works through the Neon MCP run_sql tool. Passed on production on 27.12.
do $test$
declare
  apt uuid; code text; bill uuid; ev uuid; exp uuid;
  ua uuid := '00000000-0000-0000-0000-0000000000a1';
  ub uuid := '00000000-0000-0000-0000-0000000000b1';
begin
  insert into neon_auth."user" (id, name, email, "emailVerified") values
    (ua, 'A', 'a1@test.invalid', true), (ub, 'B', 'b1@test.invalid', true);
  insert into neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
    values (gen_random_uuid(), ua::text, 'credential', ua, 'hash', now(), now());
  insert into neon_auth.session (id, "expiresAt", token, "createdAt", "updatedAt", "userId")
    values (gen_random_uuid(), now() + interval '1 day', 'tok-a1', now(), now(), ua);

  create or replace function pg_temp.as_user(u uuid) returns void language sql as $f$
    select set_config('request.jwt.claims', json_build_object('sub', u)::text, true)
  $f$;
  create or replace function pg_temp.as_owner() returns void language sql as $f$
    select set_config('request.jwt.claims', '{}', true)
  $f$;

  -- A opens an apartment, B joins. A is responsible for a fixed bill and has a pending event.
  perform pg_temp.as_user(ua); apt := create_apartment('בדיקת מחיקה'); perform pg_temp.as_owner();
  select invite_code into code from apartments where id = apt;
  perform pg_temp.as_user(ub); perform join_apartment(code); perform pg_temp.as_owner();
  insert into fixed_bills (apartment_id, name, responsible_id) values (apt, 'חשמל', ua) returning id into bill;
  insert into events (apartment_id, requester_id, type, period, decision_deadline)
    values (apt, ua, 'guests', tstzrange(now() + interval '2 days', now() + interval '2 days 3 hours'), now() + interval '1 day')
    returning id into ev;
  insert into notifications (user_id, apartment_id, kind) values (ua, apt, 'test');

  -- Signed out: refused.
  begin
    perform delete_my_account();
    raise exception 'signed-out delete should fail';
  exception when others then
    if sqlerrm <> 'Sign in first' then raise; end if;
  end;

  perform pg_temp.as_user(ua); perform delete_my_account(); perform pg_temp.as_owner();

  assert (select left_at is not null from memberships where apartment_id = apt and user_id = ua), 'A left the apartment';
  assert (select left_at is null from memberships where apartment_id = apt and user_id = ub), 'B is still in';
  assert (select responsible_id from fixed_bills where id = bill) = ub, 'bill moved to B';
  assert (select status from events where id = ev) = 'cancelled', 'pending event cancelled';
  assert not exists (select 1 from notifications where user_id = ua), 'notifications deleted';
  assert (select display_name from profiles where id = ua) = 'משתמש/ת שנמחק/ה', 'profile scrubbed';
  assert not exists (select 1 from neon_auth.account where "userId" = ua), 'password deleted';
  assert not exists (select 1 from neon_auth.session where "userId" = ua), 'sessions deleted';
  assert (select banned and email like 'deleted-%@deleted.invalid' and name = '' from neon_auth."user" where id = ua), 'auth user scrubbed and banned';
  assert (select email from neon_auth."user" where id = ub) = 'b1@test.invalid', 'B untouched';

  -- B deletes too: nobody is left, so the bill stops.
  perform pg_temp.as_user(ub); perform delete_my_account(); perform pg_temp.as_owner();
  assert (select not active from fixed_bills where id = bill), 'bill stopped when nobody is left';

  raise exception 'ALL TESTS PASSED';
end
$test$;
