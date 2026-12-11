-- Runs the idle agent-session sweep every 10 minutes.
-- Apply AFTER the first Vercel deploy, replacing the two placeholders:
--   <APP_URL>      e.g. https://omron-manual-assistant.vercel.app
--   <SWEEP_SECRET> the same value as the SWEEP_SECRET env var in Vercel
-- The secret is kept in Supabase Vault, not in this file.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('<SWEEP_SECRET>', 'sweep_secret');

select cron.schedule(
  'sweep-idle-agent-sessions',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := '<APP_URL>/api/internal/sweep-sessions',
    headers := jsonb_build_object(
      'x-sweep-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'sweep_secret')
    ),
    timeout_milliseconds := 60000
  );
  $$
);
