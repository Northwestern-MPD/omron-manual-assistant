-- Runs the idle agent-session cleanup every 10 minutes.
-- The secret is NOT in this file or in migration history. Add it once, by hand,
-- in the Supabase SQL editor, using the same value as SWEEP_SECRET in Vercel:
--   select vault.create_secret('<paste SWEEP_SECRET here>', 'sweep_secret');
-- Until that secret exists the job gets 401 from the app and changes nothing.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'sweep-idle-agent-sessions',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://omron-manual-assistant.vercel.app/api/internal/sweep-sessions',
    headers := jsonb_build_object(
      'x-sweep-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sweep_secret')
    ),
    timeout_milliseconds := 60000
  );
  $$
);
