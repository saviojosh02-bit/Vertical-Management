-- One complete, separate database schema per vertical. No table in one vertical can point at another.
do $do$
declare v text; t text; tpl text := $tpl$
create schema __v__;
revoke all on schema __v__ from public, anon;
grant usage on schema __v__ to authenticated, service_role;

create table __v__.tutors (
  id uuid primary key default gen_random_uuid(), code text unique, name text not null check (name <> ''),
  email text, phone text, country text default 'India', timezone text not null default 'Asia/Kolkata',
  courses text, meeting_link text, status text not null default 'active' check (status in ('active','on_leave','inactive')),
  notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table __v__.students (
  id uuid primary key default gen_random_uuid(), code text unique, name text not null check (name <> ''),
  parent_name text, phone text, email text, country text, timezone text not null default 'Asia/Kolkata',
  grade text, course text, level text, tutor_id uuid references __v__.tutors(id) on delete set null,
  status text not null default 'active' check (status in ('active','on_hold','inactive')),
  start_date date, end_date date, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table __v__.slots (
  id uuid primary key default gen_random_uuid(), tutor_id uuid not null references __v__.tutors(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), start_time time not null, duration_min int not null default 60 check (duration_min between 15 and 240),
  status text not null default 'open' check (status in ('open','blocked')),
  student_id uuid references __v__.students(id) on delete set null, start_date date, note text,
  start_min int generated always as (weekday * 1440 + (extract(hour from start_time) * 60 + extract(minute from start_time))::int) stored,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint slot_overlap exclude using gist (tutor_id with =, int4range(start_min, start_min + duration_min) with &&)
);
create table __v__.admissions (
  id uuid primary key default gen_random_uuid(), student_name text not null check (student_name <> ''), parent_name text,
  phone text, email text, country text, timezone text, grade text, course text, preferred_days int[] not null default '{}', preferred_time time,
  stage text not null default 'new' check (stage in ('new','demo_scheduled','demo_done','assigned','lost')),
  demo_at timestamptz, demo_tutor_id uuid references __v__.tutors(id) on delete set null, notes text,
  source text not null default 'manual' check (source in ('manual','bigin','import')), bigin_id text unique, bigin_stage text,
  student_id uuid references __v__.students(id) on delete set null, assigned_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table __v__.classes (
  id uuid primary key default gen_random_uuid(), slot_id uuid references __v__.slots(id) on delete set null,
  student_id uuid not null references __v__.students(id) on delete cascade, tutor_id uuid references __v__.tutors(id) on delete set null,
  class_date date not null, scheduled_at timestamptz not null, duration_min int not null default 60,
  status text not null default 'scheduled' check (status in ('scheduled','conducted','student_absent','tutor_absent','rescheduled','cancelled')),
  checklist jsonb not null default '{}', homework text, homework_status text not null default 'none' check (homework_status in ('none','given','submitted','checked')),
  notes text, reviewed_by uuid, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (slot_id, class_date, student_id)
);
create table __v__.checklist_items (
  id uuid primary key default gen_random_uuid(), name text not null check (name <> ''), sort int not null default 0, active boolean not null default true
);
create table __v__.activity (
  id bigint generated always as identity primary key, tbl text not null, row_id uuid, label text, action text not null,
  changes jsonb, actor uuid, at timestamptz not null default now()
);
create index on __v__.students (tutor_id); create index on __v__.students (status);
create index on __v__.slots (student_id);
create index on __v__.admissions (stage); create index on __v__.admissions (demo_tutor_id); create index on __v__.admissions (student_id);
create index on __v__.classes (scheduled_at); create index on __v__.classes (student_id); create index on __v__.classes (tutor_id);
create index on __v__.activity (at desc);

insert into __v__.checklist_items (name, sort) values ('Tutor confirmed for the class',1),('Reminder sent to parent',2),('Class link checked',3),('Lesson material ready',4),('Last homework checked',5);

create trigger slot_ins before insert on __v__.slots for each row execute function app.slot_new();
create trigger slot_upd before update or delete on __v__.slots for each row execute function app.slot_changed();
create trigger student_upd before update on __v__.students for each row execute function app.student_changed();
create trigger tutor_upd before update on __v__.tutors for each row execute function app.tutor_tz_changed();
create trigger tz before insert or update of timezone on __v__.tutors for each row execute function app.check_tz();
create trigger tz before insert or update of timezone on __v__.students for each row execute function app.check_tz();
create trigger tz before insert or update of timezone on __v__.admissions for each row execute function app.check_tz();
create trigger reviewed before update on __v__.classes for each row execute function app.class_reviewed();

-- Turn an admission into a student and book the tutor slots, all or nothing
create function __v__.assign_admission(p_admission uuid, p_slots uuid[], p_start date, p_code text default null) returns uuid
language plpgsql security invoker set search_path = '' as $f$
declare a __v__.admissions; tid uuid; sid uuid; n int;
begin
  select * into a from __v__.admissions where id = p_admission for update;
  if a.id is null then raise exception 'Admission not found'; end if;
  if a.student_id is not null or a.stage = 'assigned' then raise exception 'This admission is already assigned'; end if;
  if coalesce(cardinality(p_slots), 0) = 0 then raise exception 'Pick at least one slot'; end if;
  if a.timezone is null then raise exception 'Set the student''s time zone first'; end if;
  select tutor_id into tid from __v__.slots where id = p_slots[1];
  insert into __v__.students (code, name, parent_name, phone, email, country, timezone, grade, course, tutor_id, start_date, notes)
  values (nullif(trim(p_code), ''), a.student_name, a.parent_name, a.phone, a.email, a.country, a.timezone, a.grade, a.course, tid, p_start, a.notes) returning id into sid;
  update __v__.slots set student_id = sid, start_date = p_start where id = any(p_slots) and student_id is null and status = 'open';
  get diagnostics n = row_count;
  if n <> cardinality(p_slots) then raise exception 'One of those slots was just taken. Refresh and pick again.'; end if;
  update __v__.admissions set stage = 'assigned', student_id = sid, assigned_at = now() where id = a.id;
  return sid;
end $f$;

-- Write the class list for a date range from the weekly booked slots
create function __v__.make_classes(p_from date, p_to date) returns int language plpgsql security invoker set search_path = '' as $f$
declare n int;
begin
  if p_to - p_from > 45 then raise exception 'Range too long'; end if;
  insert into __v__.classes (slot_id, student_id, tutor_id, class_date, scheduled_at, duration_min)
  select s.id, s.student_id, s.tutor_id, d::date, (d::date + s.start_time) at time zone t.timezone, s.duration_min
  from __v__.slots s join __v__.tutors t on t.id = s.tutor_id join __v__.students st on st.id = s.student_id and st.status = 'active'
  cross join generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
  where extract(dow from d) = s.weekday and d::date >= s.start_date
  on conflict (slot_id, class_date, student_id) do nothing;
  get diagnostics n = row_count; return n;
end $f$;
revoke all on function __v__.assign_admission(uuid,uuid[],date,text), __v__.make_classes(date,date) from public, anon;
grant execute on function __v__.assign_admission(uuid,uuid[],date,text), __v__.make_classes(date,date) to authenticated, service_role;
$tpl$;
begin
  foreach v in array array['artico','clefverse','pitone'] loop
    execute replace(tpl, '__v__', v);
    foreach t in array array['tutors','students','slots','admissions','classes','checklist_items','activity'] loop
      execute format('alter table %I.%I enable row level security', v, t);
      execute format('revoke all on %I.%I from anon, authenticated', v, t);
      execute format('grant all on %I.%I to service_role', v, t);
      execute format('grant select on %I.%I to authenticated', v, t);
      if t = 'activity' then
        execute format('create policy r on %I.%I for select to authenticated using ((select app.is_admin()))', v, t);
      else
        execute format('grant insert, update, delete on %I.%I to authenticated', v, t);
        execute format('create policy r on %I.%I for select to authenticated using ((select app.can(%L)))', v, t, v);
        execute format('create policy i on %I.%I for insert to authenticated with check ((select app.can(%L)))', v, t, v);
        execute format('create policy u on %I.%I for update to authenticated using ((select app.can(%L))) with check ((select app.can(%L)))', v, t, v, v);
        -- records are removed by admins only; coordinators may delete slots and classes
        execute format('create policy d on %I.%I for delete to authenticated using ((select app.%s))', v, t,
          case when t in ('slots','classes') then format('can(%L)', v) else 'is_admin()' end);
        if t in ('tutors','students','slots','admissions','classes') then
          execute format('create trigger touch before update on %I.%I for each row execute function app.touch()', v, t);
        end if;
        if t <> 'classes' then execute format('create trigger audit after insert or update or delete on %I.%I for each row execute function app.audit()', v, t); end if;
      end if;
    end loop;
  end loop;
end $do$;

-- Which schemas the browser API can see (access is still decided row by row above)
alter role authenticator set pgrst.db_schemas = 'public, artico, clefverse, pitone';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
