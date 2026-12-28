-- How a student takes each course: 1 to 1 or Micro Batch. Booking a weekly slot fills it in
do $do$ declare v text; f text; g text; begin
  foreach v in array array['artico','clefverse','pitone'] loop
    execute format($q$alter table %I.student_subjects add column class_type text check (class_type in ('1 to 1','Micro Batch'))$q$, v);
    f := pg_get_functiondef(format('%I.book_slot', v)::regproc);
    g := replace(replace(f, '(student_id, subject, tutor_id) values (p_student, p_subject, s.tutor_id)', '(student_id, subject, tutor_id, class_type) values (p_student, p_subject, s.tutor_id, case when n = 0 then p_type else s.class_type end)'),
      'set tutor_id = excluded.tutor_id;', 'set tutor_id = excluded.tutor_id, class_type = excluded.class_type;');
    if f = g or position('class_type = excluded.class_type' in g) = 0 then raise exception 'book_slot not changed'; end if; execute g;
  end loop;
end $do$;
notify pgrst, 'reload schema';
