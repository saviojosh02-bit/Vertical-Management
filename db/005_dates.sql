-- When a student enrolled, and since when they are in their present stage
create function app.stage_dates() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.stage_at := coalesce(new.stage_at, new.received_at);
  elsif new.stage <> old.stage and new.stage_at is not distinct from old.stage_at then new.stage_at := now(); end if;
  if new.stage = 'converted' and (tg_op = 'INSERT' or old.stage <> 'converted') and new.converted_at is not null and new.enrolled_on is null then new.enrolled_on := (new.converted_at at time zone 'Asia/Kolkata')::date; end if;
  return new;
end $$;
revoke all on function app.stage_dates() from public, anon, authenticated;
do $do$ declare v text; begin
  foreach v in array array['artico','clefverse','pitone'] loop
    execute format('alter table %I.admissions add column enrolled_on date, add column stage_at timestamptz', v);
    execute format('update %I.admissions set stage_at = received_at', v);
    execute format('alter table %I.admissions alter column stage_at set not null', v);
    execute format('create trigger stage_dates before insert or update on %I.admissions for each row execute function app.stage_dates()', v);
    execute format('create index on %I.admissions (enrolled_on)', v);
  end loop;
end $do$;
notify pgrst, 'reload schema';
