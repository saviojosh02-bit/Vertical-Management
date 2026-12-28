-- Chapterone Academic Portal: shared core (who can sign in, and to which vertical)
create schema if not exists app;
revoke all on schema app from public, anon;
grant usage on schema app to authenticated, service_role;

create table public.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text not null default '',
  role text not null default 'coordinator' check (role in ('admin','coordinator')),
  verticals text[] not null default '{}' check (verticals <@ array['artico','clefverse','pitone']),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create function app.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.staff where user_id = auth.uid() and active and role = 'admin') $$;
create function app.can(v text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.staff where user_id = auth.uid() and active and (role = 'admin' or v = any(verticals))) $$;
revoke all on function app.is_admin(), app.can(text) from public;
grant execute on function app.is_admin(), app.can(text) to authenticated, service_role;

alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;
grant select on public.staff to authenticated;
grant update (name, role, verticals, active) on public.staff to authenticated;
create policy staff_read on public.staff for select to authenticated using (user_id = (select auth.uid()) or (select app.is_admin()));
-- an admin cannot lock themselves out or demote themselves
create policy staff_edit on public.staff for update to authenticated
  using ((select app.is_admin()) and user_id <> (select auth.uid())) with check ((select app.is_admin()));

-- Private tables: reachable only by the server function, never by the browser
create table app.invites (
  token_hash text primary key, user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now()
);
create table app.bigin (
  id int primary key default 1 check (id = 1), dc text not null, client_id text not null, client_secret text not null,
  refresh_token text not null, connected_at timestamptz not null default now()
);
create table app.bigin_map (
  vertical text primary key check (vertical in ('artico','clefverse','pitone')),
  pipeline_id text not null, pipeline_name text not null default '', stages text[] not null default '{}',
  last_sync timestamptz, last_result text
);
-- One web address per vertical that Zoho Forms sends new enquiries to
create table app.hooks (
  vertical text primary key check (vertical in ('artico','clefverse','pitone')),
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'), last_at timestamptz, received int not null default 0
);
insert into app.hooks (vertical) values ('artico'),('clefverse'),('pitone');
-- One-time links for tutors to fill in their own details
create table app.tutor_forms (
  token_hash text primary key, vertical text not null, tutor_id uuid not null, expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now()
);
create table app.config (key text primary key, value text not null);
insert into app.config values ('cron_key', encode(extensions.gen_random_bytes(32), 'hex'));
alter table app.invites enable row level security;
alter table app.bigin enable row level security;
alter table app.bigin_map enable row level security;
alter table app.config enable row level security;
alter table app.hooks enable row level security;
alter table app.tutor_forms enable row level security;
revoke all on all tables in schema app from public, anon, authenticated;

create function app.touch() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;

create function app.phones(variadic p text[]) returns text[] language sql immutable set search_path = '' as
$$ select coalesce(array_agg(d), '{}') from (select right(regexp_replace(x, '\D', '', 'g'), 9) d from unnest(p) x) q where length(d) >= 8 $$;
grant execute on function app.phones(text[]) to authenticated, service_role;

-- Change history, written to the vertical's own activity table
create function app.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb; d jsonb; rid uuid; lbl text;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  rid := coalesce(n->>'id', n->>'tutor_id', o->>'id', o->>'tutor_id')::uuid;
  lbl := coalesce(n->>'name', n->>'student_name', o->>'name', o->>'student_name', '');
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, n->k) into d from jsonb_object_keys(n) k where n->k is distinct from o->k and k not in ('updated_at');
    if d is null then return null; end if;
    if tg_table_name = 'tutor_private' then select jsonb_object_agg(k, 'changed') into d from jsonb_object_keys(d) k; end if;
  end if;
  execute format('insert into %I.activity(tbl,row_id,label,action,changes,actor) values ($1,$2,$3,$4,$5,$6)', tg_table_schema)
    using tg_table_name, rid, lbl, lower(tg_op), d, auth.uid();
  return null;
end $$;

create function app.check_tz() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.timezone is not null and not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone; end if;
  return new;
end $$;
revoke all on function app.touch(), app.audit(), app.check_tz() from public, anon, authenticated;

-- No public sign-ups: an account can only exist for an email an admin has added
create table app.allowed_emails (email text primary key, added_at timestamptz not null default now());
alter table app.allowed_emails enable row level security;
revoke all on app.allowed_emails from public, anon, authenticated;
create function app.gate_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from app.allowed_emails where email = lower(new.email)) then raise exception 'Sign-ups are closed. Ask an admin for access.'; end if;
  return new;
end $$;
revoke all on function app.gate_signup() from public, anon, authenticated;
create trigger gate_signup before insert on auth.users for each row execute function app.gate_signup();
