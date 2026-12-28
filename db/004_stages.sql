-- The ten stages used in Bigin. 'new' is Form Filled, 'demo_done' Demo Completed, 'converted' Enrolled, 'not_joining' Not Continuing
do $do$
declare v text; f text; g text;
begin
  foreach v in array array['artico','clefverse','pitone'] loop
    execute format('alter table %I.admissions drop constraint admissions_stage_check', v);
    execute format($q$alter table %I.admissions add constraint admissions_stage_check check (stage in ('inquiry','new','demo_booked','later_demo','demo_done','scenario','no_response','converted','finance','not_joining'))$q$, v);
    -- A student can be Enrolled before master data has them, so only a linked student counts as already added
    f := pg_get_functiondef(format('%I.convert_admission', v)::regproc); g := replace(f, $q$if a.stage = 'converted' then$q$, $q$if a.student_id is not null then$q$);
    if f = g then raise exception 'convert_admission not changed'; end if; execute g;
    f := pg_get_functiondef(format('%I.book_demo', v)::regproc); g := replace(f, $q$if st = 'converted' then$q$, $q$if st in ('converted','finance') then$q$);
    if f = g then raise exception 'book_demo not changed'; end if; execute g;
    -- New forms of active students become Enrolled; Enrolled forms are joined to their student once master data has them
    execute replace($q$create or replace function __v__.link_enrolled() returns int language plpgsql security invoker set search_path = '' as $f$
declare n int;
begin
  with m as (
    select a.id, min(s.id::text)::uuid sid from __v__.admissions a join __v__.students s on s.status = 'active'
      and lower(split_part(trim(a.student_name), ' ', 1)) = lower(split_part(trim(s.name), ' ', 1))
      and (app.phones(a.phone_father, a.phone_mother, a.phone_student) && app.phones(s.phone_father, s.phone_mother, s.phone_student)
        or lower(trim(a.parent_email)) in (lower(trim(s.parent_email)), lower(trim(s.email))) or lower(trim(a.email)) in (lower(trim(s.email)), lower(trim(s.parent_email))))
      and (a.stage <> 'new' or a.subject is null or not exists (select 1 from __v__.subjects j where j.name = a.subject) or exists (select 1 from __v__.student_subjects e where e.student_id = s.id and e.subject = a.subject))
    where not a.not_enrolled and a.student_id is null and (a.stage in ('converted', 'finance') or (a.stage = 'new' and not exists (select 1 from __v__.demos d where d.admission_id = a.id)))
    group by a.id having count(*) = 1)
  update __v__.admissions a set stage = case when a.stage = 'new' then 'converted' else a.stage end, student_id = m.sid from m where a.id = m.id;
  get diagnostics n = row_count; return n;
end $f$$q$, '__v__', v);
  end loop;
end $do$;
