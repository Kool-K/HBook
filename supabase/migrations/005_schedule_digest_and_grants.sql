-- ============================================================
-- HBook (Hitaayu Book) — Incremental Migration 005
-- Fixes & Features:
--   1. Restore backend service_role privileges on doctor_profiles and
--      patients (needed for scheduled reminder & daily schedule emails).
--   2. Add service-role-only public.daily_schedule_log table to ensure
--      "Today's Schedule" digest emails & alerts are sent once per day.
-- Safe to run after 004_mandatory_phones.sql. Preserves all RLS and
-- least-privilege authenticated/anon grants.
-- ============================================================

-- ─────────────────────────────────────────────
-- 1. Restore service_role DML privileges on doctor_profiles & patients
-- ─────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.doctor_profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.patients TO service_role;

-- ─────────────────────────────────────────────
-- 2. daily_schedule_log Table (Protected & Service-Role Only)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.daily_schedule_log (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id     UUID NOT NULL REFERENCES public.doctor_profiles(id) ON DELETE CASCADE,
  schedule_date DATE NOT NULL,
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (doctor_id, schedule_date)
);

ALTER TABLE public.daily_schedule_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.daily_schedule_log FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_schedule_log TO service_role;

DROP POLICY IF EXISTS "disallow_client_daily_schedule_log" ON public.daily_schedule_log;
CREATE POLICY "disallow_client_daily_schedule_log"
  ON public.daily_schedule_log FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_manage_daily_schedule_log" ON public.daily_schedule_log;
CREATE POLICY "service_role_manage_daily_schedule_log"
  ON public.daily_schedule_log FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
