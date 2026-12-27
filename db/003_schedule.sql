-- Bigin check every 15 minutes, and tomorrow's-week class list every night (12:10 am India)
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('bigin-sync', '*/15 * * * *', $$
  select net.http_post(url := 'https://ljculexzmzqhumnthhzg.supabase.co/functions/v1/portal',
    headers := jsonb_build_object('content-type','application/json','x-cron-key',(select value from app.config where key = 'cron_key')),
    body := '{"action":"bigin_sync"}'::jsonb, timeout_milliseconds := 60000)
  where exists (select 1 from app.bigin) $$);
select cron.schedule('make-classes', '40 18 * * *', $$
  select artico.make_classes((now() at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date + 7),
         clefverse.make_classes((now() at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date + 7),
         pitone.make_classes((now() at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date + 7) $$);
