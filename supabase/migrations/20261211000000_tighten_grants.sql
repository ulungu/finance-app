-- Security review 2026-12-11: narrower rights for signed-in users.
--
-- Supabase gives every role ALL rights on new tables by default. The first migration took away DELETE and
-- TRUNCATE, but REFERENCES and TRIGGER stayed: with TRIGGER a signed-in user (anyone can register) could
-- attach a trigger to a shared table. Now signed-in users keep only what the app uses: SELECT, INSERT,
-- UPDATE, still limited to own rows by RLS.
--
-- Safe to run more than once. Apply: Supabase dashboard → SQL Editor → paste this file → Run.

do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'categories', 'transactions', 'debts', 'budgets', 'rates', 'settings'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
  end loop;
end;
$$;

-- The trigger function is not meant to be called by anyone; triggers keep working without this right.
revoke all on function public.stamp_server_updated_at() from public, anon, authenticated;

-- New tables and functions created later in `public` must not be open to everyone by default either.
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;
