-- Chapterone Academic Portal: shared core (who can sign in, and to which vertical)
create extension if not exists btree_gist with schema extensions;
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
create table app.config (key text primary key, value text not null);
insert into app.config values ('cron_key', encode(extensions.gen_random_bytes(32), 'hex'));
alter table app.invites enable row level security;
alter table app.bigin enable row level security;
alter table app.bigin_map enable row level security;
alter table app.config enable row level security;
revoke all on all tables in schema app from public, anon, authenticated;

create function app.touch() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;

-- Change history, written to the vertical's own activity table
create function app.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb; d jsonb; rid uuid; lbl text;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  rid := coalesce(n->>'id', o->>'id')::uuid;
  lbl := coalesce(n->>'name', n->>'student_name', o->>'name', o->>'student_name', '');
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, n->k) into d from jsonb_object_keys(n) k where n->k is distinct from o->k and k not in ('updated_at');
    if d is null then return null; end if;
  end if;
  execute format('insert into %I.activity(tbl,row_id,label,action,changes,actor) values ($1,$2,$3,$4,$5,$6)', tg_table_schema)
    using tg_table_name, rid, lbl, lower(tg_op), d, auth.uid();
  return null;
end $$;

-- Future classes follow the slot: changing or freeing a slot clears its upcoming, not-yet-held classes
create function app.slot_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.student_id is null then new.start_date := null;
    elsif new.start_date is null then new.start_date := (now() at time zone 'Asia/Kolkata')::date; end if;
    if new.student_id is not null then new.status := 'open'; end if;
    if (new.student_id, new.weekday, new.start_time, new.tutor_id, new.duration_min, new.start_date)
       is not distinct from (old.student_id, old.weekday, old.start_time, old.tutor_id, old.duration_min, old.start_date) then return new; end if;
  end if;
  execute format('delete from %I.classes where slot_id = $1 and status = ''scheduled'' and scheduled_at > now()', tg_table_schema) using old.id;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create function app.slot_new() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.student_id is null then new.start_date := null;
  else new.status := 'open'; new.start_date := coalesce(new.start_date, (now() at time zone 'Asia/Kolkata')::date); end if;
  return new;
end $$;
create function app.student_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'inactive' and old.status <> 'inactive' then
    new.end_date := coalesce(new.end_date, (now() at time zone 'Asia/Kolkata')::date);
    execute format('update %I.slots set student_id = null where student_id = $1', tg_table_schema) using new.id;
  end if;
  if new.status = 'active' and old.status = 'inactive' then new.end_date := null; end if;
  if new.status <> 'active' and old.status = 'active' then
    execute format('delete from %I.classes where student_id = $1 and status = ''scheduled'' and scheduled_at > now()', tg_table_schema) using new.id;
  end if;
  return new;
end $$;
create function app.tutor_tz_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.timezone <> old.timezone then
    execute format('delete from %I.classes where tutor_id = $1 and slot_id is not null and status = ''scheduled'' and scheduled_at > now()', tg_table_schema) using new.id;
  end if;
  return new;
end $$;
create function app.check_tz() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.timezone is not null and not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone; end if;
  return new;
end $$;
create function app.class_reviewed() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.status, new.homework, new.homework_status, new.checklist, new.notes) is distinct from (old.status, old.homework, old.homework_status, old.checklist, old.notes) then
    new.reviewed_by := auth.uid(); new.reviewed_at := now(); end if;
  return new;
end $$;
revoke all on function app.touch(), app.audit(), app.slot_changed(), app.slot_new(), app.student_changed(), app.tutor_tz_changed(), app.check_tz(), app.class_reviewed() from public, anon, authenticated;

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
