-- Reasons, notes and history on every enquiry; demo dates; enrolment with courses; invoices; class status; tutors' own slot link
create function app.me() returns text language sql stable security definer set search_path = '' as $$ select coalesce(nullif(name, ''), email) from public.staff where user_id = auth.uid() $$;
revoke all on function app.me() from public, anon; grant execute on function app.me() to authenticated, service_role;
-- One lasting link per tutor. New students show up in it on their own
create table app.slot_links (tutor_id uuid primary key, token text not null unique, vertical text not null, created_at timestamptz not null default now());
alter table app.slot_links enable row level security; revoke all on app.slot_links from public, anon, authenticated;

create or replace function app.stage_dates() returns trigger language plpgsql set search_path = '' as $$
declare t date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if tg_op = 'INSERT' then new.stage_at := coalesce(new.stage_at, new.received_at);
  elsif new.stage <> old.stage then
    if new.stage_at is not distinct from old.stage_at then new.stage_at := now(); end if;
    if new.reason is not distinct from old.reason then new.reason := null; end if;
  end if;
  if new.stage = 'converted' and (tg_op = 'INSERT' or old.stage <> 'converted') and new.converted_at is not null and new.enrolled_on is null then new.enrolled_on := (new.converted_at at time zone 'Asia/Kolkata')::date; end if;
  if new.stage = 'not_joining' then new.lost_on := coalesce(new.lost_on, t); else new.lost_on := null; new.lost_reason := null; end if;
  return new;
end $$;

do $do$ declare v text; t text; f text; g text; tpl text := $tpl$
alter table __v__.admissions add column more_subjects text[] not null default '{}', add column reason text, add column lost_on date, add column lost_reason text,
  add column finance_open boolean not null default false, add column invoice_sent_on date;
alter table __v__.demos add column booked_on date not null default (now() at time zone 'Asia/Kolkata')::date, add column confirmed boolean not null default false;
update __v__.demos set booked_on = (created_at at time zone 'Asia/Kolkata')::date;
alter table __v__.students add column inactive_reason text;
alter table __v__.student_subjects add column sub_tutor_id uuid references __v__.tutors(id) on delete set null, add column class_note text, add column state_on date,
  add column class_state text not null default 'continuing' check (class_state in ('continuing','holiday','paused','stopped'));
create index on __v__.student_subjects (sub_tutor_id);
alter table __v__.tutors add column slots_filled_at timestamptz;

create table __v__.admission_notes (id uuid primary key default gen_random_uuid(), admission_id uuid not null references __v__.admissions(id) on delete cascade,
  stage text not null, reason text, body text, follow_up_on date, by_name text default app.me(), created_at timestamptz not null default now(), check (coalesce(reason, body, '') <> '' or follow_up_on is not null));
create index on __v__.admission_notes (admission_id); create index on __v__.admission_notes (created_at desc);
create table __v__.admission_log (id bigint generated always as identity primary key, admission_id uuid not null references __v__.admissions(id) on delete cascade,
  kind text not null, stage text, from_stage text, detail text, by_name text, at timestamptz not null default now());
create index on __v__.admission_log (admission_id); create index on __v__.admission_log (at desc);

/* The newest reason and follow-up date show on the card */
create function __v__.note_added() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  update __v__.admissions set reason = coalesce(new.reason, reason), follow_up_date = coalesce(new.follow_up_on, follow_up_date), lost_reason = case when stage = 'not_joining' then coalesce(new.reason, lost_reason) else lost_reason end where id = new.admission_id;
  return null;
end $f$;
create trigger added after insert on __v__.admission_notes for each row execute function __v__.note_added();

create function __v__.log_admission() returns trigger language plpgsql security definer set search_path = '' as $f$
declare c text;
begin
  if tg_op = 'INSERT' then insert into __v__.admission_log (admission_id, kind, stage, by_name) values (new.id, 'added', new.stage, app.me()); return null; end if;
  if new.stage <> old.stage then insert into __v__.admission_log (admission_id, kind, stage, from_stage, by_name) values (new.id, 'stage', new.stage, old.stage, app.me()); end if;
  select string_agg(k, ', ') into c from jsonb_object_keys(to_jsonb(new)) k where to_jsonb(new)->k is distinct from to_jsonb(old)->k
    and k not in ('updated_at','stage','stage_at','reason','student_id','converted_at','raw','bigin_stage','bigin_id','not_enrolled','lost_on','lost_reason','finance_open');
  if c is not null and not (new.stage <> old.stage and c in ('follow_up_date','enrolled_on')) then insert into __v__.admission_log (admission_id, kind, detail, by_name) values (new.id, 'change', c, app.me()); end if;
  return null;
end $f$;
create trigger log after insert or update on __v__.admissions for each row execute function __v__.log_admission();

/* What the parent wrote in the form fills the gaps in master data */
create function __v__.fill_student(p_student uuid, a __v__.admissions) returns void language sql security definer set search_path = '' as $f$
  update __v__.students s set dob = coalesce(s.dob, a.dob), gender = coalesce(nullif(s.gender,''), a.gender), email = coalesce(nullif(s.email,''), a.email), grade = coalesce(nullif(s.grade,''), a.grade), school = coalesce(nullif(s.school,''), a.school),
    country = coalesce(nullif(s.country,''), a.country), state = coalesce(nullif(s.state,''), a.state), city = coalesce(nullif(s.city,''), a.city), address = coalesce(nullif(s.address,''), a.address), timezone = coalesce(s.timezone, a.timezone),
    parent_name = coalesce(nullif(s.parent_name,''), a.parent_name), parent_email = coalesce(nullif(s.parent_email,''), a.parent_email), phone_father = coalesce(nullif(s.phone_father,''), a.phone_father), phone_mother = coalesce(nullif(s.phone_mother,''), a.phone_mother), phone_student = coalesce(nullif(s.phone_student,''), a.phone_student),
    notes = coalesce(nullif(s.notes,''), a.notes) where s.id = p_student $f$;
create function __v__.linked() returns trigger language plpgsql security definer set search_path = '' as $f$
begin if new.student_id is not null then perform __v__.fill_student(new.student_id, new); end if; return null; end $f$;
create trigger linked after insert or update of student_id on __v__.admissions for each row execute function __v__.linked();

/* Holiday and paused keep the weekly time. Not continuing gives it back to the tutor */
create function __v__.class_state() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if new.class_state = old.class_state then return null; end if;
  if new.class_state = 'stopped' then delete from __v__.slot_students x using __v__.slots s where s.id = x.slot_id and x.student_id = new.student_id and s.subject = new.subject;
  else delete from __v__.classes c where c.kind = 'regular' and c.status = 'scheduled' and c.scheduled_at > now() and c.slot_id in (select x.slot_id from __v__.slot_students x join __v__.slots s on s.id = x.slot_id where x.student_id = new.student_id and s.subject = new.subject); end if;
  return null;
end $f$;
create trigger state after update of class_state on __v__.student_subjects for each row execute function __v__.class_state();

create or replace function __v__.make_classes(p_from date, p_to date) returns void language plpgsql security invoker set search_path = '' as $f$
begin
  if p_to - p_from > 45 then raise exception 'Range too long'; end if;
  insert into __v__.classes (slot_id, tutor_id, subject, class_date, scheduled_at, duration_min)
  select s.id, s.tutor_id, s.subject, d::date, (d::date + s.start_time) at time zone t.timezone, s.duration_min
  from __v__.slots s join __v__.tutors t on t.id = s.tutor_id cross join generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
  where s.state = 'open' and extract(dow from d) = s.weekday
    and exists (select 1 from __v__.slot_students x join __v__.students st on st.id = x.student_id where x.slot_id = s.id and st.status = 'active' and x.start_date <= d::date
      and not exists (select 1 from __v__.student_subjects e where e.student_id = x.student_id and e.subject = s.subject and e.class_state <> 'continuing'))
  on conflict (slot_id, class_date) do nothing;
  insert into __v__.class_students (class_id, student_id)
  select c.id, x.student_id from __v__.classes c join __v__.slot_students x on x.slot_id = c.slot_id and x.start_date <= c.class_date join __v__.students st on st.id = x.student_id and st.status = 'active'
  where c.class_date between p_from and p_to and c.kind = 'regular' and c.status = 'scheduled' and c.reviewed_at is null
    and not exists (select 1 from __v__.student_subjects e where e.student_id = x.student_id and e.subject = c.subject and e.class_state <> 'continuing')
  on conflict do nothing;
end $f$;

/* Enrol: master data, courses with tutor, sub tutor and class type, weekly slots, first tasks and the finance step. All or nothing */
create function __v__.enrol(p_admission uuid, p_code text, p_start date, p_courses jsonb) returns uuid language plpgsql security invoker set search_path = '' as $f$
declare a __v__.admissions; sid uuid; c jsonb; x text;
begin
  select * into a from __v__.admissions where id = p_admission for update;
  if a.id is null then raise exception 'Admission not found'; end if;
  if a.student_id is not null then raise exception 'This student is already in master data'; end if;
  if coalesce(trim(p_code), '') = '' then raise exception 'Type the CAS ID'; end if;
  if coalesce(jsonb_array_length(p_courses), 0) = 0 then raise exception 'Add at least one course'; end if;
  insert into __v__.students (code, name, timezone, start_date) values (trim(p_code), a.student_name, a.timezone, p_start) returning id into sid;
  for c in select * from jsonb_array_elements(p_courses) loop
    if coalesce(c->>'subject', '') = '' then raise exception 'Choose the subject'; end if;
    if coalesce(c->>'tutor', '') = '' then raise exception 'Choose the tutor for %', c->>'subject'; end if;
    if coalesce(jsonb_array_length(c->'slots'), 0) > 0 and a.timezone is null then raise exception 'Set the student''s time zone first'; end if;
    insert into __v__.student_subjects (student_id, subject, tutor_id, sub_tutor_id, class_type) values (sid, c->>'subject', (c->>'tutor')::uuid, nullif(c->>'sub_tutor', '')::uuid, c->>'type');
    for x in select jsonb_array_elements_text(coalesce(c->'slots', '[]')) loop perform __v__.book_slot(x::uuid, sid, c->>'subject', c->>'type', coalesce((c->>'seats')::int, 3), 60, p_start); end loop;
  end loop;
  insert into __v__.tasks (student_id, name, sort) select sid, name, sort from __v__.checklist_items where section = 'new_admission' and active;
  update __v__.demos set status = case when scheduled_at <= now() then 'completed' else 'cancelled' end where admission_id = a.id and status = 'booked';
  update __v__.admissions set stage = 'converted', student_id = sid, converted_at = coalesce(converted_at, now()), subject = p_courses->0->>'subject',
    more_subjects = array(select y->>'subject' from jsonb_array_elements(p_courses) with ordinality q(y, n) where n > 1 order by n), follow_up_date = null, finance_open = a.stage <> 'converted' and a.invoice_sent_on is null where id = a.id;
  return sid;
end $f$;

/* A tutor's whole week in one go: free times, each student's class status and each student's times.
   p = {"open": ["1 16:00", ...], "students": [{"id": <student_subjects.id>, "state", "note", "type", "times": ["1 17:00", ...]}]}. Weekday 0 is Sunday, times in the tutor's zone */
create function __v__.save_tutor_slots(p_tutor uuid, p jsonb) returns void language plpgsql security invoker set search_path = '' as $f$
declare r record; s __v__.slots; n int; t date := (now() at time zone 'Asia/Kolkata')::date;
begin
  perform 1 from __v__.tutors where id = p_tutor for update; if not found then raise exception 'Tutor not found'; end if;
  for r in select (x->>'id')::uuid id, coalesce(x->>'state', 'continuing') st, nullif(trim(x->>'note'), '') note, nullif(x->>'type', '') ty from jsonb_array_elements(p->'students') x loop
    update __v__.student_subjects set state_on = case when class_state <> r.st then t else state_on end, class_state = r.st, class_note = r.note, class_type = coalesce(r.ty, class_type) where id = r.id and tutor_id = p_tutor;
    if not found then raise exception 'The student list has changed. Reload the page and try again'; end if;
  end loop;
  delete from __v__.slot_students q using __v__.slots o, __v__.student_subjects e, jsonb_array_elements(p->'students') x
    where o.id = q.slot_id and o.tutor_id = p_tutor and e.id = (x->>'id')::uuid and e.tutor_id = p_tutor and q.student_id = e.student_id and o.subject = e.subject and (o.state = 'holiday' or not (x->'times') ? (o.weekday || ' ' || to_char(o.start_time, 'HH24:MI')));
  update __v__.slots o set state = 'open' where o.tutor_id = p_tutor and o.state <> 'open' and (p->'open') ? (o.weekday || ' ' || to_char(o.start_time, 'HH24:MI'));
  insert into __v__.slots (tutor_id, weekday, start_time) select distinct p_tutor, split_part(k, ' ', 1)::int, split_part(k, ' ', 2)::time from jsonb_array_elements_text(p->'open') k on conflict (tutor_id, weekday, start_time) do nothing;
  for r in select e.student_id, e.subject, coalesce(e.class_type, '1 to 1') ty, st.name, split_part(k, ' ', 1)::int wd, split_part(k, ' ', 2)::time tm from jsonb_array_elements(p->'students') x join __v__.student_subjects e on e.id = (x->>'id')::uuid join __v__.students st on st.id = e.student_id, jsonb_array_elements_text(x->'times') k where e.class_state <> 'stopped' order by wd, tm loop
    insert into __v__.slots (tutor_id, weekday, start_time) values (p_tutor, r.wd, r.tm) on conflict (tutor_id, weekday, start_time) do update set state = 'open' returning * into s;
    continue when exists (select 1 from __v__.slot_students where slot_id = s.id and student_id = r.student_id);
    select count(*) into n from __v__.slot_students where slot_id = s.id;
    if n > 0 and (r.ty <> 'Micro Batch' or s.class_type <> 'Micro Batch') then raise exception '% has the same time as another student. Set both to Micro Batch or change the time', r.name; end if;
    if n > 0 and n >= s.seats then update __v__.slots set seats = n + 1 where id = s.id; end if;
    perform __v__.book_slot(s.id, r.student_id, r.subject, r.ty, 3, 60, t);
  end loop;
  delete from __v__.slots o where o.tutor_id = p_tutor and not (p->'open') ? (o.weekday || ' ' || to_char(o.start_time, 'HH24:MI')) and not exists (select 1 from __v__.slot_students where slot_id = o.id)
    and not exists (select 1 from __v__.slots b where b.tutor_id = p_tutor and b.weekday = o.weekday and b.id <> o.id and o.start_time >= b.start_time and extract(epoch from o.start_time - b.start_time) < b.duration_min * 60 and exists (select 1 from __v__.slot_students where slot_id = b.id));
end $f$;
drop function __v__.convert_admission(uuid,uuid[],text,text,int,int,date,text);
revoke all on function __v__.note_added(), __v__.log_admission(), __v__.linked(), __v__.class_state(), __v__.fill_student(uuid, __v__.admissions), __v__.enrol(uuid,text,date,jsonb), __v__.save_tutor_slots(uuid,jsonb) from public, anon, authenticated;
grant execute on function __v__.enrol(uuid,text,date,jsonb), __v__.save_tutor_slots(uuid,jsonb) to authenticated, service_role;
update __v__.checklist_items set name = 'Time and slot discussed with the tutor' where section = 'new_admission' and name = 'Tutor informed';
update __v__.checklist_items set name = 'First message sent by the tutor' where section = 'new_admission' and name = 'First class scheduled';
$tpl$;
begin
  foreach v in array array['artico','clefverse','pitone'] loop
    execute replace(tpl, '__v__', v);
    f := pg_get_functiondef(format('%I.book_slot', v)::regproc);
    g := replace(f, 'class_type = excluded.class_type;', $q$class_type = excluded.class_type, class_state = case when student_subjects.class_state = 'stopped' then 'continuing' else student_subjects.class_state end;$q$);
    if f = g then raise exception 'book_slot not changed'; end if; execute g;
    -- Dates and gaps that can be filled from what is already there, without writing it to the history
    execute format('alter table %1$I.admissions disable trigger user; update %1$I.admissions set lost_on = (stage_at at time zone ''Asia/Kolkata'')::date where stage = ''not_joining''; alter table %1$I.admissions enable trigger user', v);
    execute format('do $x$ declare a %1$I.admissions; begin for a in select * from %1$I.admissions where student_id is not null order by received_at desc loop perform %1$I.fill_student(a.student_id, a); end loop; end $x$', v);
    foreach t in array array['admission_notes','admission_log'] loop
      execute format('alter table %1$I.%2$I enable row level security; revoke all on %1$I.%2$I from anon, authenticated; grant all on %1$I.%2$I to service_role; grant select on %1$I.%2$I to authenticated; create policy r on %1$I.%2$I for select to authenticated using ((select app.can(%3$L)))', v, t, v);
    end loop;
    execute format('grant insert (admission_id, stage, reason, body, follow_up_on), delete on %1$I.admission_notes to authenticated; create policy i on %1$I.admission_notes for insert to authenticated with check ((select app.can(%2$L))); create policy d on %1$I.admission_notes for delete to authenticated using ((select app.can(%2$L)))', v, v);
  end loop;
end $do$;
notify pgrst, 'reload schema';
