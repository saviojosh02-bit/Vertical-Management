-- One complete, separate database schema per vertical. No table in one vertical can point at another.
do $do$
declare v text; t text; subj text[]; tpl text := $tpl$
create schema __v__;
revoke all on schema __v__ from public, anon;
grant usage on schema __v__ to authenticated, service_role;

create table __v__.subjects (id uuid primary key default gen_random_uuid(), name text not null unique check (name <> ''), sort int not null default 0, active boolean not null default true);

/* Tutor database: what coordinators may see */
create table __v__.tutors (
  id uuid primary key default gen_random_uuid(), code text unique, name text not null check (name <> ''), phone text, email text, gender text,
  country text default 'India', timezone text not null default 'Asia/Kolkata', subjects text[] not null default '{}', meeting_link text,
  status text not null default 'active' check (status in ('active','on_leave','inactive')), form_sent_at timestamptz, form_filled_at timestamptz,
  notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
/* Tutor database: ID, bank and salary details, admins only */
create table __v__.tutor_private (
  tutor_id uuid primary key references __v__.tutors(id) on delete cascade,
  dob date, address text, qualification text, main_subject text, pan text, aadhaar text, bank_name text, bank_branch text, bank_account text, ifsc text,
  pincode text, state text, locality text, district text, father_name text, declaration boolean not null default false,
  role text, commitment_hours numeric, enrolment_date date, raise_date date, contract_expiry date, salary numeric, reviewer text, uan text, esi text,
  updated_at timestamptz not null default now()
);

/* Master data */
create table __v__.students (
  id uuid primary key default gen_random_uuid(), code text unique, name text not null check (name <> ''), dob date, gender text, email text, grade text, school text,
  country text, state text, city text, address text, timezone text, parent_name text, parent_email text, phone_father text, phone_mother text, phone_student text,
  status text not null default 'active' check (status in ('active','on_hold','inactive')), start_date date, end_date date, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table __v__.student_subjects (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references __v__.students(id) on delete cascade, subject text not null,
  tutor_id uuid references __v__.tutors(id) on delete set null, unique (student_id, subject)
);

/* Tutor slots: weekly start times in the tutor's own time zone */
create table __v__.slots (
  id uuid primary key default gen_random_uuid(), tutor_id uuid not null references __v__.tutors(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6), start_time time not null, state text not null default 'open' check (state in ('open','blocked','holiday')),
  subjects text[] not null default '{}', subject text, class_type text not null default '1 to 1' check (class_type in ('1 to 1','Micro Batch')),
  seats int not null default 1 check (seats between 1 and 20), duration_min int not null default 60 check (duration_min between 15 and 240), note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (tutor_id, weekday, start_time)
);
create table __v__.slot_students (
  id uuid primary key default gen_random_uuid(), slot_id uuid not null references __v__.slots(id) on delete cascade,
  student_id uuid not null references __v__.students(id) on delete cascade, start_date date not null, unique (slot_id, student_id)
);

/* New admissions: every enquiry from Zoho Forms, Bigin, a file or typed in */
create table __v__.admissions (
  id uuid primary key default gen_random_uuid(), student_name text not null check (student_name <> ''), dob date, gender text, email text, grade text, school text,
  country text, state text, city text, address text, timezone text, parent_name text, parent_email text, phone_father text, phone_mother text, phone_student text,
  subject text, preferred_days int[] not null default '{}', preferred_time time, notes text,
  stage text not null default 'new' check (stage in ('new','demo_booked','demo_done','converted','not_joining')), follow_up_date date,
  source text not null default 'manual' check (source in ('manual','zoho_form','bigin','import')), raw jsonb, bigin_id text unique, bigin_stage text,
  received_at timestamptz not null default now(), student_id uuid references __v__.students(id) on delete set null, converted_at timestamptz, not_enrolled boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table __v__.demos (
  id uuid primary key default gen_random_uuid(), admission_id uuid not null references __v__.admissions(id) on delete cascade,
  tutor_id uuid references __v__.tutors(id) on delete set null, slot_id uuid references __v__.slots(id) on delete set null, subject text,
  scheduled_at timestamptz not null, duration_min int not null default 60,
  status text not null default 'booked' check (status in ('booked','completed','no_show','moved','cancelled')),
  parent_told boolean not null default false, tutor_told boolean not null default false, feedback text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table __v__.tasks (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references __v__.students(id) on delete cascade, name text not null, sort int not null default 0,
  done_at timestamptz, done_by uuid, created_at timestamptz not null default now()
);

/* Review system */
create table __v__.classes (
  id uuid primary key default gen_random_uuid(), slot_id uuid references __v__.slots(id) on delete set null, tutor_id uuid references __v__.tutors(id) on delete set null,
  subject text, class_date date not null, scheduled_at timestamptz not null, duration_min int not null default 60,
  kind text not null default 'regular' check (kind in ('regular','extra','moved')), moved_from uuid unique references __v__.classes(id) on delete cascade,
  status text not null default 'scheduled' check (status in ('scheduled','conducted','not_conducted','rescheduled','cancelled')),
  checklist jsonb not null default '{}', homework text, homework_status text not null default 'none' check (homework_status in ('none','given','submitted','checked')), notes text,
  reviewed_at timestamptz, reviewed_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (slot_id, class_date)
);
create table __v__.class_students (
  class_id uuid not null references __v__.classes(id) on delete cascade, student_id uuid not null references __v__.students(id) on delete cascade,
  attended boolean, primary key (class_id, student_id)
);
create table __v__.checklist_items (
  id uuid primary key default gen_random_uuid(), section text not null check (section in ('pre_class','new_admission')), name text not null check (name <> ''), sort int not null default 0, active boolean not null default true
);
create table __v__.templates (kind text primary key, body text not null);
create table __v__.activity (
  id bigint generated always as identity primary key, tbl text not null, row_id uuid, label text, action text not null, changes jsonb, actor uuid, at timestamptz not null default now()
);
create index on __v__.students (status); create index on __v__.student_subjects (tutor_id);
create index on __v__.slot_students (student_id);
create index on __v__.admissions (stage); create index on __v__.admissions (received_at desc); create index on __v__.admissions (student_id);
create index on __v__.demos (scheduled_at); create index on __v__.demos (admission_id); create index on __v__.demos (tutor_id); create index on __v__.demos (slot_id);
create index on __v__.tasks (student_id); create index on __v__.tasks (created_at) where done_at is null;
create index on __v__.classes (scheduled_at); create index on __v__.classes (tutor_id); create index on __v__.classes (scheduled_at) where reviewed_at is null;
create index on __v__.class_students (student_id); create index on __v__.activity (at desc);

insert into __v__.checklist_items (section, name, sort) values
 ('pre_class','Reminder message sent',1),('pre_class','Class message sent',2),('pre_class','Class link shared',3),
 ('new_admission','Group created',1),('new_admission','Initial message sent',2),('new_admission','Tutor informed',3),('new_admission','First class scheduled',4);
insert into __v__.templates values
 ('demo_parent', E'Hello {parent},\n\nThe {subject} demo class for {student} at {vertical} is booked.\n\nDate: {date}\nTime: {student_time} ({place} time)\nTutor: {tutor}\nClass link: {link}\n\nPlease join 5 minutes early.\n\nChapterone Academy'),
 ('demo_tutor', E'Hello {tutor},\n\nYou have a demo class.\n\nStudent: {student} ({place})\nSubject: {subject}\nDate and time: {india_time} India time\n\nPlease confirm.'),
 ('welcome_parent', E'Hello {parent},\n\nWelcome to {vertical}. {student}''s {subject} classes are confirmed:\n{timings}\n\nFirst class: {date}\nTutor: {tutor}\nClass link: {link}\n\nChapterone Academy'),
 ('welcome_tutor', E'Hello {tutor},\n\nA new student is assigned to you.\n\nStudent: {student} ({place})\nSubject: {subject}\nClasses, India time:\n{timings}\nFirst class: {date}\n\nPlease confirm.'),
 ('class_reminder', E'Hello {parent},\n\nReminder: {student} has {subject} class with {tutor} on {date} at {student_time} ({place} time).\nClass link: {link}\n\nChapterone Academy'),
 ('class_moved', E'Hello {parent},\n\n{student}''s {subject} class is moved to {date}, {student_time} ({place} time), with {tutor}.\nClass link: {link}\n\nChapterone Academy');

/* A place in a slot is only given when the slot is open, has a free seat, and the tutor is not teaching at that time */
create function __v__.seat_check() returns trigger language plpgsql security definer set search_path = '' as $f$
declare s __v__.slots; n int; m int;
begin
  select * into s from __v__.slots where id = new.slot_id;
  perform 1 from __v__.tutors where id = s.tutor_id for update;
  if s.state = 'blocked' then raise exception 'This slot is blocked'; end if;
  select count(*) into n from __v__.slot_students where slot_id = s.id;
  if n >= s.seats then raise exception 'This slot is already full'; end if;
  m := s.weekday * 1440 + (extract(epoch from s.start_time) / 60)::int;
  if exists (select 1 from __v__.slots o where o.tutor_id = s.tutor_id and o.id <> s.id and exists (select 1 from __v__.slot_students x where x.slot_id = o.id)
     and int4range(m, m + s.duration_min) && int4range(o.weekday * 1440 + (extract(epoch from o.start_time) / 60)::int, o.weekday * 1440 + (extract(epoch from o.start_time) / 60)::int + o.duration_min))
  then raise exception 'The tutor already has a class that overlaps this time'; end if;
  return new;
end $f$;
create trigger seat before insert on __v__.slot_students for each row execute function __v__.seat_check();

/* Upcoming classes are rebuilt from the slot whenever its students change */
create function __v__.slot_moved() returns trigger language plpgsql security definer set search_path = '' as $f$
declare sid uuid := case when tg_op = 'DELETE' then old.slot_id else new.slot_id end;
begin
  delete from __v__.classes where slot_id = sid and kind = 'regular' and status = 'scheduled' and scheduled_at > now();
  if tg_op = 'DELETE' and not exists (select 1 from __v__.slot_students where slot_id = sid) then
    update __v__.slots set subject = null, class_type = '1 to 1', seats = 1, duration_min = 60, state = case when state = 'holiday' then 'open' else state end where id = sid; end if;
  return null;
end $f$;
create trigger moved after insert or delete on __v__.slot_students for each row execute function __v__.slot_moved();
create function __v__.slot_state() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if tg_op = 'DELETE' then delete from __v__.classes where slot_id = old.id and kind = 'regular' and status = 'scheduled' and scheduled_at > now(); return old; end if;
  if new.state = 'blocked' and exists (select 1 from __v__.slot_students where slot_id = new.id) then raise exception 'Take the student out before blocking this slot'; end if;
  if new.state <> old.state then delete from __v__.classes where slot_id = new.id and kind = 'regular' and status = 'scheduled' and scheduled_at > now(); end if;
  return new;
end $f$;
create trigger state before update or delete on __v__.slots for each row execute function __v__.slot_state();
create function __v__.student_state() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if new.status = old.status then return new; end if;
  if new.status = 'inactive' then new.end_date := coalesce(new.end_date, (now() at time zone 'Asia/Kolkata')::date); delete from __v__.slot_students where student_id = new.id;
  elsif old.status = 'inactive' then new.end_date := null; end if;
  if new.status = 'on_hold' then delete from __v__.classes c where c.kind = 'regular' and c.status = 'scheduled' and c.scheduled_at > now() and c.slot_id in (select slot_id from __v__.slot_students where student_id = new.id); end if;
  return new;
end $f$;
create trigger state before update on __v__.students for each row execute function __v__.student_state();
create trigger tz before insert or update of timezone on __v__.tutors for each row execute function app.check_tz();
create trigger tz before insert or update of timezone on __v__.students for each row execute function app.check_tz();
create trigger tz before insert or update of timezone on __v__.admissions for each row execute function app.check_tz();

/* Book a student into a weekly slot, or into a batch that still has a seat */
create function __v__.book_slot(p_slot uuid, p_student uuid, p_subject text, p_type text, p_seats int, p_duration int, p_start date) returns void
language plpgsql security invoker set search_path = '' as $f$
declare s __v__.slots; n int;
begin
  select * into s from __v__.slots where id = p_slot for update;
  if s.id is null then raise exception 'This slot no longer exists'; end if;
  if s.state = 'blocked' then raise exception 'This slot is blocked'; end if;
  if coalesce(p_subject, '') = '' then raise exception 'Choose the subject'; end if;
  select count(*) into n from __v__.slot_students where slot_id = p_slot;
  if n = 0 then update __v__.slots set subject = p_subject, class_type = p_type, seats = case when p_type = '1 to 1' then 1 else greatest(p_seats, 2) end, duration_min = p_duration, state = 'open' where id = p_slot;
  elsif s.subject is distinct from p_subject then raise exception 'This batch is for %', s.subject; end if;
  insert into __v__.slot_students (slot_id, student_id, start_date) values (p_slot, p_student, p_start);
  insert into __v__.student_subjects (student_id, subject, tutor_id) values (p_student, p_subject, s.tutor_id) on conflict (student_id, subject) do update set tutor_id = excluded.tutor_id;
end $f$;

/* Book (or move) a demo on one date of a tutor's open slot */
create function __v__.book_demo(p_admission uuid, p_slot uuid, p_date date, p_subject text, p_duration int, p_replace uuid default null) returns uuid
language plpgsql security invoker set search_path = '' as $f$
declare s __v__.slots; tz text; ts timestamptz; m int; d uuid; st text;
begin
  select stage into st from __v__.admissions where id = p_admission for update;
  if st is null then raise exception 'Admission not found'; end if;
  if st = 'converted' then raise exception 'This student is already converted'; end if;
  if coalesce(p_subject, '') = '' then raise exception 'Choose the subject'; end if;
  select * into s from __v__.slots where id = p_slot;
  if s.id is null or s.state <> 'open' then raise exception 'This slot is not open'; end if;
  if extract(dow from p_date) <> s.weekday then raise exception 'That date is not on this slot''s day'; end if;
  select timezone into tz from __v__.tutors where id = s.tutor_id for update;
  ts := (p_date + s.start_time) at time zone tz;
  if ts < now() then raise exception 'That time has already passed'; end if;
  m := s.weekday * 1440 + (extract(epoch from s.start_time) / 60)::int;
  if exists (select 1 from __v__.slots o join __v__.slot_students x on x.slot_id = o.id where o.tutor_id = s.tutor_id and x.start_date <= p_date and o.state = 'open'
     and int4range(m, m + p_duration) && int4range(o.weekday * 1440 + (extract(epoch from o.start_time) / 60)::int, o.weekday * 1440 + (extract(epoch from o.start_time) / 60)::int + o.duration_min))
  then raise exception 'The tutor has a class at that time'; end if;
  if exists (select 1 from __v__.demos where tutor_id = s.tutor_id and status = 'booked' and id is distinct from p_replace
     and tstzrange(scheduled_at, scheduled_at + make_interval(mins => duration_min)) && tstzrange(ts, ts + make_interval(mins => p_duration)))
  then raise exception 'The tutor already has a demo at that time'; end if;
  if p_replace is not null then update __v__.demos set status = 'moved' where id = p_replace and admission_id = p_admission; end if;
  if exists (select 1 from __v__.demos where admission_id = p_admission and status = 'booked') then raise exception 'This student already has a demo booked'; end if;
  insert into __v__.demos (admission_id, tutor_id, slot_id, subject, scheduled_at, duration_min) values (p_admission, s.tutor_id, p_slot, p_subject, ts, p_duration) returning id into d;
  update __v__.admissions set stage = 'demo_booked', subject = p_subject, follow_up_date = null where id = p_admission;
  return d;
end $f$;

/* Converted: into master data, weekly slots booked, and the first tasks created. All or nothing */
create function __v__.convert_admission(p_admission uuid, p_slots uuid[], p_subject text, p_type text, p_seats int, p_duration int, p_start date, p_code text) returns uuid
language plpgsql security invoker set search_path = '' as $f$
declare a __v__.admissions; sid uuid; x uuid;
begin
  select * into a from __v__.admissions where id = p_admission for update;
  if a.id is null then raise exception 'Admission not found'; end if;
  if a.stage = 'converted' then raise exception 'This student is already converted'; end if;
  if coalesce(cardinality(p_slots), 0) = 0 then raise exception 'Pick at least one slot'; end if;
  if a.timezone is null then raise exception 'Set the student''s time zone first'; end if;
  insert into __v__.students (code, name, dob, gender, email, grade, school, country, state, city, address, timezone, parent_name, parent_email, phone_father, phone_mother, phone_student, start_date, notes)
  values (nullif(trim(p_code), ''), a.student_name, a.dob, a.gender, a.email, a.grade, a.school, a.country, a.state, a.city, a.address, a.timezone, a.parent_name, a.parent_email, a.phone_father, a.phone_mother, a.phone_student, p_start, a.notes) returning id into sid;
  foreach x in array p_slots loop perform __v__.book_slot(x, sid, p_subject, p_type, p_seats, p_duration, p_start); end loop;
  insert into __v__.tasks (student_id, name, sort) select sid, name, sort from __v__.checklist_items where section = 'new_admission' and active;
  update __v__.demos set status = case when scheduled_at <= now() then 'completed' else 'cancelled' end where admission_id = a.id and status = 'booked';
  update __v__.admissions set stage = 'converted', student_id = sid, converted_at = now(), subject = p_subject, follow_up_date = null where id = a.id;
  return sid;
end $f$;

/* A form whose student is already active: same first name, same phone or email, and no new subject asked for */
create function __v__.link_enrolled() returns int language plpgsql security invoker set search_path = '' as $f$
declare n int;
begin
  with m as (
    select a.id, min(s.id::text)::uuid sid from __v__.admissions a join __v__.students s on s.status = 'active'
      and lower(split_part(trim(a.student_name), ' ', 1)) = lower(split_part(trim(s.name), ' ', 1))
      and (app.phones(a.phone_father, a.phone_mother, a.phone_student) && app.phones(s.phone_father, s.phone_mother, s.phone_student)
        or lower(trim(a.parent_email)) in (lower(trim(s.parent_email)), lower(trim(s.email))) or lower(trim(a.email)) in (lower(trim(s.email)), lower(trim(s.parent_email))))
      and (a.subject is null or not exists (select 1 from __v__.subjects j where j.name = a.subject) or exists (select 1 from __v__.student_subjects e where e.student_id = s.id and e.subject = a.subject))
    where a.stage = 'new' and not a.not_enrolled and not exists (select 1 from __v__.demos d where d.admission_id = a.id)
    group by a.id having count(*) = 1)
  update __v__.admissions a set stage = 'converted', student_id = m.sid from m where a.id = m.id;
  get diagnostics n = row_count; return n;
end $f$;

/* Write the class list for a date range from the weekly booked slots */
create function __v__.make_classes(p_from date, p_to date) returns void language plpgsql security invoker set search_path = '' as $f$
begin
  if p_to - p_from > 45 then raise exception 'Range too long'; end if;
  insert into __v__.classes (slot_id, tutor_id, subject, class_date, scheduled_at, duration_min)
  select s.id, s.tutor_id, s.subject, d::date, (d::date + s.start_time) at time zone t.timezone, s.duration_min
  from __v__.slots s join __v__.tutors t on t.id = s.tutor_id cross join generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
  where s.state = 'open' and extract(dow from d) = s.weekday
    and exists (select 1 from __v__.slot_students x join __v__.students st on st.id = x.student_id where x.slot_id = s.id and st.status = 'active' and x.start_date <= d::date)
  on conflict (slot_id, class_date) do nothing;
  insert into __v__.class_students (class_id, student_id)
  select c.id, x.student_id from __v__.classes c join __v__.slot_students x on x.slot_id = c.slot_id and x.start_date <= c.class_date join __v__.students st on st.id = x.student_id and st.status = 'active'
  where c.class_date between p_from and p_to and c.kind = 'regular' and c.status = 'scheduled' and c.reviewed_at is null
  on conflict do nothing;
end $f$;

/* Give a rescheduled class its new date, or change that date */
create function __v__.move_class(p_class uuid, p_at timestamptz, p_tutor uuid default null) returns uuid language plpgsql security invoker set search_path = '' as $f$
declare c __v__.classes; n uuid;
begin
  select * into c from __v__.classes where id = p_class for update;
  if c.id is null then raise exception 'Class not found'; end if;
  if c.status in ('conducted','cancelled') then raise exception 'This class is already closed'; end if;
  update __v__.classes set status = 'rescheduled', reviewed_at = now(), reviewed_by = auth.uid() where id = c.id;
  select id into n from __v__.classes where moved_from = c.id;
  if n is not null then
    if exists (select 1 from __v__.classes where id = n and status <> 'scheduled') then raise exception 'The moved class is already reviewed'; end if;
    update __v__.classes set scheduled_at = p_at, class_date = (p_at at time zone 'Asia/Kolkata')::date, tutor_id = coalesce(p_tutor, tutor_id), reviewed_at = null where id = n; return n;
  end if;
  insert into __v__.classes (tutor_id, subject, class_date, scheduled_at, duration_min, kind, moved_from) values (coalesce(p_tutor, c.tutor_id), c.subject, (p_at at time zone 'Asia/Kolkata')::date, p_at, c.duration_min, 'moved', c.id) returning id into n;
  insert into __v__.class_students (class_id, student_id) select n, student_id from __v__.class_students where class_id = c.id;
  return n;
end $f$;

/* Close a review: the class leaves the daily list */
create function __v__.review_class(p_class uuid, p_status text, p_checklist jsonb, p_attended uuid[], p_homework text, p_homework_status text, p_notes text) returns void
language plpgsql security invoker set search_path = '' as $f$
begin
  if p_status not in ('conducted','not_conducted','rescheduled','cancelled') then raise exception 'Say whether the class was conducted'; end if;
  update __v__.classes set status = p_status, checklist = p_checklist, homework = nullif(trim(p_homework), ''), homework_status = p_homework_status, notes = nullif(trim(p_notes), ''), reviewed_at = now(), reviewed_by = auth.uid() where id = p_class;
  if not found then raise exception 'Class not found'; end if;
  update __v__.class_students set attended = case when p_status = 'conducted' then student_id = any(p_attended) else null end where class_id = p_class;
end $f$;
revoke all on all functions in schema __v__ from public, anon, authenticated;
grant execute on function __v__.book_slot(uuid,uuid,text,text,int,int,date), __v__.book_demo(uuid,uuid,date,text,int,uuid), __v__.convert_admission(uuid,uuid[],text,text,int,int,date,text), __v__.link_enrolled(), __v__.make_classes(date,date), __v__.move_class(uuid,timestamptz,uuid), __v__.review_class(uuid,text,jsonb,uuid[],text,text,text) to authenticated, service_role;
$tpl$;
begin
  foreach v in array array['artico','clefverse','pitone'] loop
    execute replace(tpl, '__v__', v);
    subj := case v when 'artico' then array['Pencil Drawing & Sketching','Painting (Watercolour, Oil Painting)','Contemporary Dance (Bollywood, Hip-Hop)','Classical Dance (Bharatanatyam, Mohiniyattam)','Mixed Creative Arts']
      when 'clefverse' then array['Piano','Drum','Guitar','Violin','Western Vocal','Carnatic Vocal'] else array['Coding'] end;
    execute format('insert into %I.subjects (name, sort) select x, n from unnest($1) with ordinality u(x, n)', v) using subj;
    foreach t in array array['subjects','tutors','tutor_private','students','student_subjects','slots','slot_students','admissions','demos','tasks','classes','class_students','checklist_items','templates','activity'] loop
      execute format('alter table %I.%I enable row level security', v, t);
      execute format('revoke all on %I.%I from anon, authenticated', v, t);
      execute format('grant all on %I.%I to service_role', v, t);
      execute format('grant select on %I.%I to authenticated', v, t);
      if t = 'activity' then execute format('create policy r on %I.%I for select to authenticated using ((select app.is_admin()))', v, t); continue; end if;
      execute format('grant insert, update, delete on %I.%I to authenticated', v, t);
      -- private tutor details: admins only. Subjects, checklists and message wording: everyone in the vertical reads, admins change
      execute format('create policy r on %I.%I for select to authenticated using ((select app.%s))', v, t, case when t = 'tutor_private' then 'is_admin()' else format('can(%L)', v) end);
      execute format('create policy i on %I.%I for insert to authenticated with check ((select app.%s))', v, t, case when t in ('tutor_private','subjects','checklist_items','templates') then 'is_admin()' else format('can(%L)', v) end);
      execute format('create policy u on %1$I.%2$I for update to authenticated using ((select app.%3$s)) with check ((select app.%3$s))', v, t, case when t in ('tutor_private','subjects','checklist_items','templates') then 'is_admin()' else format('can(%L)', v) end);
      execute format('create policy d on %I.%I for delete to authenticated using ((select app.%s))', v, t, case when t in ('slots','slot_students','student_subjects','classes','class_students','demos','tasks') then format('can(%L)', v) else 'is_admin()' end);
      if t in ('tutors','tutor_private','students','slots','admissions','demos','classes') then execute format('create trigger touch before update on %I.%I for each row execute function app.touch()', v, t); end if;
      if t in ('subjects','tutors','tutor_private','students','slots','admissions','demos') then execute format('create trigger audit after insert or update or delete on %I.%I for each row execute function app.audit()', v, t); end if;
    end loop;
  end loop;
end $do$;

-- Which schemas the browser API can see (access is still decided row by row above)
alter role authenticator set pgrst.db_schemas = 'public, artico, clefverse, pitone';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
