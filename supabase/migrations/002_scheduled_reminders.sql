-- ============================================================
-- HBook (Hitaayu Book) — Scheduled Reminder Job Setup
-- Optional: Run this in Supabase SQL Editor after deploying the
-- `process-reminders` Edge Function or Next.js `/api/reminders/process` endpoint.
-- ============================================================

-- Enable pg_cron & pg_net if available in your Supabase plan:
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Example: Invoke the Supabase Edge Function daily at 08:00 AM IST (02:30 UTC).
-- Replace YOUR_PROJECT_REF and YOUR_SERVICE_ROLE_OR_REMINDER_SECRET before running.
--
-- SELECT cron.schedule(
--   'hbook-daily-reminders',
--   '30 2 * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/process-reminders',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer YOUR_REMINDER_SECRET'
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
