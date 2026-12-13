-- OPTIONAL after deploying functions and configuring matching secrets.
-- Replace placeholders locally in SQL Editor; never commit actual secrets.
-- Enable pg_cron and pg_net in Database > Extensions first.
select vault.create_secret('https://YOUR_PROJECT.supabase.co','drivetrack_project_url');
select vault.create_secret('YOUR_LONG_RANDOM_CRON_SECRET','drivetrack_mail_cron_secret');
select cron.schedule('drivetrack-mail-every-5-min','*/5 * * * *', $$
 select net.http_post(url := (select decrypted_secret from vault.decrypted_secrets where name='drivetrack_project_url')||'/functions/v1/send-notifications',
 headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='drivetrack_mail_cron_secret')),
 body := '{}'::jsonb, timeout_milliseconds := 120000);
$$);
