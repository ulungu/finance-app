-- Finance app: cloud copy of the phone database (see «Синхронизация с Supabase.md").
--
-- Rules:
-- * Tables mirror app/src/db/schema.ts (snake_case column names are the same), plus user_id and server_updated_at.
-- * Every row belongs to one user; RLS lets a user see and change only own rows. Nobody can DELETE:
--   removal is the soft-delete flag `deleted`, so other devices learn about it.
-- * Money is bigint minor units, ids are uuid, operation dates are `date`.
-- * No foreign keys between tables on purpose: a phone may push an operation before its account.
-- * `updated_at` is the time of the edit on the device; on conflicts the newer edit wins (sync_push).
--   `server_updated_at` is stamped by the server on every write and drives sync_pull.
--
-- Apply: Supabase dashboard → SQL Editor → paste this file → Run (or `supabase db push`).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.accounts (
  user_id            uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                 uuid        not null,
  name               text        not null,
  type               text        not null default 'regular' check (type in ('regular', 'debt', 'savings')),
  currency           text        not null check (char_length(currency) between 3 and 4),
  icon               text        not null default 'wallet',
  color              text        not null default '#4B57C8',
  description        text,
  initial_balance    bigint      not null default 0,
  credit_limit       bigint,
  goal_amount        bigint,
  include_in_total   boolean     not null default true,
  is_main            boolean     not null default false,
  archived           boolean     not null default false,
  sort_order         integer     not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted            boolean     not null default false,
  server_updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.categories (
  user_id            uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                 uuid        not null,
  kind               text        not null check (kind in ('expense', 'income')),
  name               text        not null,
  icon               text        not null default 'tag',
  color              text        not null default '#4B57C8',
  parent_id          uuid,
  archived           boolean     not null default false,
  sort_order         integer     not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted            boolean     not null default false,
  server_updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- Expenses, incomes, transfers (account_id → to_account_id with both amounts and the rate),
-- personal-debt money moves and balance corrections.
create table public.transactions (
  user_id            uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                 uuid        not null,
  type               text        not null check (type in ('expense', 'income', 'transfer', 'debt_in', 'debt_out', 'adjust_in', 'adjust_out')),
  date               date        not null,
  time               text,
  account_id         uuid        not null,
  category_id        uuid,
  subcategory_id     uuid,
  amount             bigint      not null,
  currency           text        not null check (char_length(currency) between 3 and 4),
  account_amount     bigint,
  to_account_id      uuid,
  to_amount          bigint,
  rate               numeric,
  note               text,
  debt_id            uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted            boolean     not null default false,
  server_updated_at  timestamptz not null default now(),
  primary key (user_id, id),
  check (type <> 'transfer' or (to_account_id is not null and to_amount is not null))
);

create table public.debts (
  user_id             uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                  uuid        not null,
  person              text        not null,
  direction           text        not null check (direction in ('i_owe', 'owed_to_me')),
  amount              bigint      not null,
  currency            text        not null check (char_length(currency) between 3 and 4),
  due_date            date,
  comment             text,
  repaid_amount       bigint      not null default 0,
  closed              boolean     not null default false,
  include_in_finances boolean     not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted             boolean     not null default false,
  server_updated_at   timestamptz not null default now(),
  primary key (user_id, id)
);

-- Monthly plan in the main currency; month = 'YYYY-MM'. Targets a category or a savings account.
create table public.budgets (
  user_id            uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                 uuid        not null,
  month              text        not null check (month ~ '^\d{4}-\d{2}$'),
  category_id        uuid,
  account_id         uuid,
  limit_amount       bigint      not null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted            boolean     not null default false,
  server_updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- Price of 1 unit of `currency` in PRB on `date` (bank rate of the PRB central bank, or a manual one).
create table public.rates (
  user_id            uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  date               date        not null,
  currency           text        not null check (char_length(currency) between 3 and 4),
  rate_to_prb        numeric     not null check (rate_to_prb > 0),
  source             text        not null check (source in ('bank', 'manual')),
  updated_at         timestamptz not null default now(),
  server_updated_at  timestamptz not null default now(),
  primary key (user_id, date, currency)
);

-- Portable settings only (main currency, theme, month start day, start screen, number format).
-- Device-bound ones (PIN, backup spreadsheet id, ...) never leave the phone.
create table public.settings (
  user_id            uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  key                text        not null,
  value              jsonb       not null,
  updated_at         timestamptz not null default now(),
  server_updated_at  timestamptz not null default now(),
  primary key (user_id, key)
);

create index accounts_pull_idx     on public.accounts     (user_id, server_updated_at);
create index categories_pull_idx   on public.categories   (user_id, server_updated_at);
create index transactions_pull_idx on public.transactions (user_id, server_updated_at);
create index transactions_date_idx on public.transactions (user_id, date);
create index debts_pull_idx        on public.debts        (user_id, server_updated_at);
create index budgets_pull_idx      on public.budgets      (user_id, server_updated_at);
create index rates_pull_idx        on public.rates        (user_id, server_updated_at);
create index settings_pull_idx     on public.settings     (user_id, server_updated_at);

-- ---------------------------------------------------------------------------
-- server_updated_at is always stamped by the server
-- ---------------------------------------------------------------------------

create or replace function public.stamp_server_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'categories', 'transactions', 'debts', 'budgets', 'rates', 'settings'] loop
    execute format(
      'create trigger stamp_server_updated_at before insert or update on public.%I
         for each row execute function public.stamp_server_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row level security: own rows only, no deletes
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['accounts', 'categories', 'transactions', 'debts', 'budgets', 'rates', 'settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke delete, truncate on public.%I from authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format(
      'create policy "own rows: read" on public.%I for select to authenticated
         using (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: add" on public.%I for insert to authenticated
         with check (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: change" on public.%I for update to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sync API (called from the phone, later from Kotlin and the web version)
-- ---------------------------------------------------------------------------

-- Upserts changed rows. `changes` = {"accounts": [row, ...], "transactions": [...], ...}; a row uses the
-- same column names as the tables above (user_id and server_updated_at are ignored if sent; unknown
-- columns are ignored too). A row replaces the stored one only if its updated_at is newer.
-- Returns {"accounts": <rows written>, ...}. Runs as the caller, so RLS still applies.
create or replace function public.sync_push(changes jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid     uuid := auth.uid();
  t       text;
  items   jsonb;
  pk      text[];
  cols    text;
  upd     text;
  written integer;
  result  jsonb := '{}'::jsonb;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  -- Parents first, so the order is natural even though there are no foreign keys.
  foreach t in array array['settings', 'rates', 'accounts', 'categories', 'debts', 'transactions', 'budgets'] loop
    items := changes -> t;
    continue when items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0;

    pk := case t
      when 'rates'    then array['user_id', 'date', 'currency']
      when 'settings' then array['user_id', 'key']
      else array['user_id', 'id']
    end;

    select string_agg(format('%I', c.column_name), ', ' order by c.ordinal_position),
           string_agg(format('%1$I = excluded.%1$I', c.column_name), ', ' order by c.ordinal_position)
             filter (where c.column_name <> all (pk))
      into cols, upd
      from information_schema.columns c
     where c.table_schema = 'public' and c.table_name = t and c.column_name <> 'server_updated_at';

    execute format(
      $sql$
        insert into public.%1$I as cur (%2$s)
        select %2$s
          from jsonb_populate_recordset(
                 null::public.%1$I,
                 (select jsonb_agg(r || jsonb_build_object('user_id', $2)) from jsonb_array_elements($1) r))
        on conflict (%3$s) do update set %4$s
        where cur.updated_at < excluded.updated_at
      $sql$,
      t, cols, array_to_string(pk, ', '), upd)
    using items, uid;

    get diagnostics written = row_count;
    result := result || jsonb_build_object(t, written);
  end loop;

  return result;
end;
$$;

-- Returns own rows written after `since` (all rows when null), plus the server time:
-- {"server_time": "...", "accounts": [...], ...}. Rows come without user_id.
-- The client should pass a `since` a little earlier than the last server_time it got (e.g. 1 minute):
-- a slow concurrent write may be stamped before it becomes visible. Re-sent rows are harmless,
-- the client keeps the newer updated_at.
create or replace function public.sync_pull(since timestamptz default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t      text;
  part   jsonb;
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  result := jsonb_build_object('server_time', clock_timestamp());

  foreach t in array array['settings', 'rates', 'accounts', 'categories', 'debts', 'transactions', 'budgets'] loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x) - ''user_id'' order by x.server_updated_at), ''[]''::jsonb)
         from public.%I x
        where $1 is null or x.server_updated_at > $1', t)
    into part
    using since;
    result := result || jsonb_build_object(t, part);
  end loop;

  return result;
end;
$$;

-- «Отправить данные телефона в облако (облако заменится)»: marks every own row deleted with updated_at = `deleted_at`
-- (the phone's current time), after which the phone pushes its rows with an updated_at later than `deleted_at`.
-- Other devices receive the deletions on their next pull.
create or replace function public.sync_mark_all_deleted(deleted_at timestamptz)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t text;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  foreach t in array array['accounts', 'categories', 'transactions', 'debts', 'budgets'] loop
    execute format(
      'update public.%I set deleted = true, updated_at = $1 where user_id = auth.uid() and not deleted', t)
    using deleted_at;
  end loop;
end;
$$;

revoke all on function public.sync_push(jsonb)          from public, anon;
revoke all on function public.sync_pull(timestamptz)    from public, anon;
revoke all on function public.sync_mark_all_deleted(timestamptz) from public, anon;
grant execute on function public.sync_push(jsonb)        to authenticated;
grant execute on function public.sync_pull(timestamptz)  to authenticated;
grant execute on function public.sync_mark_all_deleted(timestamptz) to authenticated;
