-- Lesson reminders: Supabase calls the site every 15 minutes.
--
-- Run once in Supabase → SQL Editor, AFTER migration 0008.
--
-- Before running, replace PASTE_CRON_SECRET_HERE below with the value of
-- CRON_SECRET from Vercel (Settings → Environment Variables). If you cannot
-- see that value, make up a new one (Latin letters and digits, 30–40
-- characters), put it in Vercel as CRON_SECRET, redeploy, and paste the
-- same value here.
--
-- The secret is stored in Supabase Vault, encrypted, not in the job text.
-- Safe to run again: it replaces the secret and the job.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- The secret
select vault.delete_secret(id) from vault.secrets where name = 'inverted_forest_cron_secret';
select vault.create_secret('PASTE_CRON_SECRET_HERE', 'inverted_forest_cron_secret');

-- The job
select cron.unschedule('inverted-forest-lesson-reminders')
where exists (select 1 from cron.job where jobname = 'inverted-forest-lesson-reminders');

select cron.schedule(
  'inverted-forest-lesson-reminders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://inverted-forest.vercel.app/api/cron/reminders',
    headers := jsonb_build_object(
      'authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'inverted_forest_cron_secret')
    ),
    timeout_milliseconds := 30000
  );
  $$
);

-- Check: should list one job.
select jobname, schedule, active from cron.job where jobname = 'inverted-forest-lesson-reminders';
