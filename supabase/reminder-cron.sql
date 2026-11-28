-- Italiano ogni giorno: run the reminder function every 15 minutes. See supabase/REMINDER.md, step 6.
-- Run this in YOUR Supabase SQL editor AFTER the function is deployed and a test notification has reached your phone.
-- Replace the two <...> values first, keeping the quotes. Do not save the filled-in copy into the repository.
-- If a value is still a placeholder or has the wrong shape, you get an error and nothing is saved.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

-- Check the two values, then keep them in Supabase Vault (safe to run again: old copies are removed first).
do $setup$
declare
  address text := '<your project address, like https://abcdefgh.supabase.co>';
  secret  text := '<the CRON_SECRET value from tools/vapid-keys.mjs>';
begin
  if address !~ '^https://[A-Za-z0-9.-]+$' or address = 'https://abcdefgh.supabase.co' then
    raise exception 'Nothing was saved. Replace the first value with your project address only, like https://yourprojectcode.supabase.co: no < >, spaces or final /.';
  end if;
  if secret !~ '^[A-Za-z0-9_-]{32,}$' then
    raise exception 'Nothing was saved. Replace the second value with what follows CRON_SECRET= only: no < >, spaces or quotes.';
  end if;
  delete from vault.secrets where name in ('italiano_project_url', 'italiano_cron_secret');
  perform vault.create_secret(address, 'italiano_project_url');
  perform vault.create_secret(secret, 'italiano_cron_secret');
end
$setup$;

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
