-- Nobody waits without an end: for a lock, for one question, or for a program that stopped halfway through a change.
do $$
begin
  if exists (select from pg_roles where rolname = 'anvaya_app') then
    alter role anvaya_app set lock_timeout = '5s';
    alter role anvaya_app set statement_timeout = '20s';
    alter role anvaya_app set idle_in_transaction_session_timeout = '30s';
  end if;
exception when insufficient_privilege then
  raise notice 'Whoever owns anvaya_app has to set its limits on waiting. The next lines say how.';
end $$;
