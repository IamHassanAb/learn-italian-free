-- Italiano ogni giorno: run the reminder function every 15 minutes. See supabase/REMINDER.md, step 6.
-- Run this in YOUR Supabase SQL editor AFTER the function is deployed and a test notification has reached your phone.
-- Replace the two <...> values first. Do not save the filled-in copy into the repository.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

-- Keep the two values in Supabase Vault (safe to run again: old copies are removed first).
delete from vault.secrets where name in ('italiano_project_url', 'italiano_cron_secret');
select vault.create_secret('<your project address, like https://abcdefgh.supabase.co>', 'italiano_project_url');
select vault.create_secret('<the CRON_SECRET value from tools/vapid-keys.mjs>', 'italiano_cron_secret');

-- Scheduling under the same name again replaces the old job.
select cron.schedule('italiano-reminder', '*/15 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'italiano_project_url') || '/functions/v1/reminder',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'italiano_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$);

-- To check it, a quarter of an hour later (a 200 with counts means it ran):
--   select status_code, content, created from net._http_response order by created desc limit 5;
-- To stop all reminders:
--   select cron.unschedule('italiano-reminder');
