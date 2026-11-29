-- ============================================================
-- HBook (Hitaayu Book) — Production Database Schema
-- Run this in the Supabase SQL editor (Project → SQL Editor)
-- Safe to run on a fresh database or re-run without conflicts.
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─────────────────────────────────────────────
-- 1. Custom ENUM Types (Idempotent)
-- ─────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE public.appointment_status AS ENUM (
    'scheduled',
    'contacted',
    'completed',
    'rescheduled',
    'cancelled'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.followup_type AS ENUM (
    'general',
    'medicine',
    'local_application',
    'crushed_tablets',
    'other'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ─────────────────────────────────────────────
-- 2. doctor_profiles Table & RLS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.doctor_profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT,
  clinic_name TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.doctor_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "doctors_select_profile" ON public.doctor_profiles;
CREATE POLICY "doctors_select_profile"
  ON public.doctor_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "doctors_insert_profile" ON public.doctor_profiles;
CREATE POLICY "doctors_insert_profile"
  ON public.doctor_profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "doctors_update_profile" ON public.doctor_profiles;
CREATE POLICY "doctors_update_profile"
  ON public.doctor_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ─────────────────────────────────────────────
-- 3. patients Table & RLS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.patients (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id   UUID NOT NULL REFERENCES public.doctor_profiles(id) ON DELETE CASCADE,
  full_name   TEXT NOT NULL,
  phone       TEXT,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS patients_doctor_id_idx ON public.patients(doctor_id);
CREATE INDEX IF NOT EXISTS patients_name_idx ON public.patients USING gin(to_tsvector('simple', full_name));
CREATE UNIQUE INDEX IF NOT EXISTS patients_doctor_lower_name_phone_idx
  ON public.patients(doctor_id, LOWER(TRIM(full_name)), COALESCE(NULLIF(TRIM(phone), ''), ''));

ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "doctors_select_patients" ON public.patients;
CREATE POLICY "doctors_select_patients"
  ON public.patients FOR SELECT
  TO authenticated
  USING (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_insert_patients" ON public.patients;
CREATE POLICY "doctors_insert_patients"
  ON public.patients FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_update_patients" ON public.patients;
CREATE POLICY "doctors_update_patients"
  ON public.patients FOR UPDATE
  TO authenticated
  USING (auth.uid() = doctor_id)
  WITH CHECK (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_delete_patients" ON public.patients;
CREATE POLICY "doctors_delete_patients"
  ON public.patients FOR DELETE
  TO authenticated
  USING (auth.uid() = doctor_id);

-- ─────────────────────────────────────────────
-- 4. appointments Table & RLS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.appointments (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id        UUID NOT NULL REFERENCES public.doctor_profiles(id) ON DELETE CASCADE,
  patient_id       UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  followup_number  INTEGER NOT NULL,
  followup_type    public.followup_type NOT NULL DEFAULT 'general',
  appointment_date DATE NOT NULL,
  reminder_days    INTEGER NOT NULL DEFAULT 7,
  reminder_date    DATE GENERATED ALWAYS AS (appointment_date - reminder_days) STORED,
  notes            TEXT,
  status           public.appointment_status NOT NULL DEFAULT 'scheduled',
  rescheduled_from UUID REFERENCES public.appointments(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reminder_days_range CHECK (reminder_days >= 0 AND reminder_days <= 365),
  UNIQUE (patient_id, followup_number)
);

-- Ensure check constraint for reminder_days between 0 and 365
DO $$ BEGIN
  ALTER TABLE public.appointments
    ADD CONSTRAINT reminder_days_range CHECK (reminder_days >= 0 AND reminder_days <= 365);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS appointments_doctor_date_idx
  ON public.appointments(doctor_id, appointment_date);
CREATE INDEX IF NOT EXISTS appointments_patient_idx
  ON public.appointments(patient_id);
CREATE INDEX IF NOT EXISTS appointments_reminder_date_idx
  ON public.appointments(reminder_date, status);

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

-- Clean up legacy policy if present
DROP POLICY IF EXISTS "doctors_own_appointments" ON public.appointments;

-- Strengthened RLS: A doctor can only SELECT/UPDATE/DELETE appointments whose patient belongs to that same doctor
DROP POLICY IF EXISTS "doctors_select_appointments" ON public.appointments;
CREATE POLICY "doctors_select_appointments"
  ON public.appointments FOR SELECT
  TO authenticated
  USING (
    auth.uid() = doctor_id
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = appointments.patient_id
        AND p.doctor_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "doctors_update_appointments" ON public.appointments;
CREATE POLICY "doctors_update_appointments"
  ON public.appointments FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = doctor_id
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = appointments.patient_id
        AND p.doctor_id = auth.uid()
    )
  )
  WITH CHECK (
    auth.uid() = doctor_id
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = appointments.patient_id
        AND p.doctor_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "doctors_delete_appointments" ON public.appointments;
CREATE POLICY "doctors_delete_appointments"
  ON public.appointments FOR DELETE
  TO authenticated
  USING (
    auth.uid() = doctor_id
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.id = appointments.patient_id
        AND p.doctor_id = auth.uid()
    )
  );

-- Direct client INSERT on appointments is disallowed to prevent bypassing atomic sequential numbering.
-- Appointments must be created via public.create_appointment_atomic()
DROP POLICY IF EXISTS "disallow_direct_appointment_insert" ON public.appointments;
CREATE POLICY "disallow_direct_appointment_insert"
  ON public.appointments FOR INSERT
  TO authenticated
  WITH CHECK (false);

-- ─────────────────────────────────────────────
-- 5. push_subscriptions Table & RLS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id   UUID NOT NULL REFERENCES public.doctor_profiles(id) ON DELETE CASCADE,
  endpoint    TEXT NOT NULL UNIQUE,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "doctors_select_push_subs" ON public.push_subscriptions;
CREATE POLICY "doctors_select_push_subs"
  ON public.push_subscriptions FOR SELECT
  TO authenticated
  USING (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_insert_push_subs" ON public.push_subscriptions;
CREATE POLICY "doctors_insert_push_subs"
  ON public.push_subscriptions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_update_push_subs" ON public.push_subscriptions;
CREATE POLICY "doctors_update_push_subs"
  ON public.push_subscriptions FOR UPDATE
  TO authenticated
  USING (auth.uid() = doctor_id)
  WITH CHECK (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_delete_push_subs" ON public.push_subscriptions;
CREATE POLICY "doctors_delete_push_subs"
  ON public.push_subscriptions FOR DELETE
  TO authenticated
  USING (auth.uid() = doctor_id);

-- ─────────────────────────────────────────────
-- 6. notifications Table & RLS
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.notifications (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  doctor_id       UUID NOT NULL REFERENCES public.doctor_profiles(id) ON DELETE CASCADE,
  appointment_id  UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  title           TEXT NOT NULL,
  body            TEXT NOT NULL,
  read            BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notifications_doctor_read_idx
  ON public.notifications(doctor_id, read, sent_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "doctors_select_notifications" ON public.notifications;
CREATE POLICY "doctors_select_notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_insert_notifications" ON public.notifications;
CREATE POLICY "doctors_insert_notifications"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_update_notifications" ON public.notifications;
CREATE POLICY "doctors_update_notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = doctor_id)
  WITH CHECK (auth.uid() = doctor_id);

DROP POLICY IF EXISTS "doctors_delete_notifications" ON public.notifications;
CREATE POLICY "doctors_delete_notifications"
  ON public.notifications FOR DELETE
  TO authenticated
  USING (auth.uid() = doctor_id);

-- ─────────────────────────────────────────────
-- 7. reminder_log Table (Protected & Service-Role Only)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.reminder_log (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  appointment_id  UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  sent_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(appointment_id)
);

ALTER TABLE public.reminder_log ENABLE ROW LEVEL SECURITY;

-- Revoke all direct client privileges from PUBLIC, anon, and authenticated roles
REVOKE ALL ON TABLE public.reminder_log FROM PUBLIC, anon, authenticated;

-- Explicitly grant required DML privileges to backend service_role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.reminder_log TO service_role;

-- Block anon and authenticated via RLS and explicitly allow service_role
DROP POLICY IF EXISTS "service_role_only" ON public.reminder_log;
DROP POLICY IF EXISTS "disallow_client_reminder_log" ON public.reminder_log;
CREATE POLICY "disallow_client_reminder_log"
  ON public.reminder_log FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_manage_reminder_log" ON public.reminder_log;
CREATE POLICY "service_role_manage_reminder_log"
  ON public.reminder_log FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ─────────────────────────────────────────────
-- 8. Functions (SECURITY DEFINER with SET search_path = '')
-- ─────────────────────────────────────────────

-- 8a. Atomic appointment creation with sequential numbering
CREATE OR REPLACE FUNCTION public.create_appointment_atomic(
  p_patient_id       UUID,
  p_followup_type    public.followup_type DEFAULT 'general',
  p_appointment_date DATE DEFAULT CURRENT_DATE,
  p_reminder_days    INTEGER DEFAULT 7,
  p_notes            TEXT DEFAULT NULL
)
RETURNS SETOF public.appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_doctor_id UUID := auth.uid();
  v_next_num  INTEGER;
  v_row       public.appointments%ROWTYPE;
  v_days      INTEGER;
BEGIN
  IF v_doctor_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Validate reminder_days range
  v_days := COALESCE(p_reminder_days, 7);
  IF v_days < 0 OR v_days > 365 THEN
    RAISE EXCEPTION 'reminder_days must be between 0 and 365';
  END IF;

  -- Lock the patient row to serialize concurrent creation and verify patient ownership
  PERFORM 1
  FROM public.patients
  WHERE id = p_patient_id
    AND doctor_id = v_doctor_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Patient not found or unauthorized';
  END IF;

  -- Calculate next sequential follow-up number
  SELECT COALESCE(MAX(followup_number), 0) + 1 INTO v_next_num
  FROM public.appointments
  WHERE patient_id = p_patient_id;

  INSERT INTO public.appointments (
    doctor_id,
    patient_id,
    followup_number,
    followup_type,
    appointment_date,
    reminder_days,
    notes,
    status
  ) VALUES (
    v_doctor_id,
    p_patient_id,
    v_next_num,
    COALESCE(p_followup_type, 'general'::public.followup_type),
    COALESCE(p_appointment_date, CURRENT_DATE),
    v_days,
    p_notes,
    'scheduled'::public.appointment_status
  )
  RETURNING * INTO v_row;

  RETURN NEXT v_row;
END;
$$;

-- 8b. Safe follow-up number calculator
CREATE OR REPLACE FUNCTION public.get_next_followup_number(p_patient_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_doctor_id UUID := auth.uid();
  v_max INTEGER;
BEGIN
  IF v_doctor_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT COALESCE(MAX(followup_number), 0) INTO v_max
  FROM public.appointments
  WHERE patient_id = p_patient_id
    AND doctor_id = v_doctor_id;
  RETURN v_max + 1;
END;
$$;

-- 8c. Reset reminder log when rescheduled or cancelled
CREATE OR REPLACE FUNCTION public.handle_appointment_reminder_reset()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'cancelled'::public.appointment_status OR OLD.reminder_date IS DISTINCT FROM NEW.reminder_date THEN
    DELETE FROM public.reminder_log WHERE appointment_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS appointments_reminder_reset ON public.appointments;
CREATE TRIGGER appointments_reminder_reset
  AFTER UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.handle_appointment_reminder_reset();

-- 8d. Auto-create doctor profile on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.doctor_profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 8e. Updated_at timestamp helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS patients_updated_at ON public.patients;
CREATE TRIGGER patients_updated_at
  BEFORE UPDATE ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS appointments_updated_at ON public.appointments;
CREATE TRIGGER appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS doctor_profiles_updated_at ON public.doctor_profiles;
CREATE TRIGGER doctor_profiles_updated_at
  BEFORE UPDATE ON public.doctor_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─────────────────────────────────────────────
-- 9. Explicit Least-Privilege Grants & Restrictions
-- ─────────────────────────────────────────────
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Revoke broad privileges (including TRUNCATE, REFERENCES, TRIGGER) before granting minimal DML
REVOKE ALL ON TABLE public.doctor_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.patients FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.appointments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.push_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated;

-- Grant only required DML privileges to authenticated users (RLS still enforces row-level ownership)
GRANT SELECT, INSERT, UPDATE ON TABLE public.doctor_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.patients TO authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.appointments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notifications TO authenticated;

-- Explicitly maintain required DML privileges for backend service_role
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.appointments TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notifications TO service_role;

-- Explicitly revoke EXECUTE from PUBLIC and anon, and grant only to authenticated
REVOKE ALL ON FUNCTION public.create_appointment_atomic(UUID, public.followup_type, DATE, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_appointment_atomic(UUID, public.followup_type, DATE, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_next_followup_number(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_next_followup_number(UUID) TO authenticated;

-- Lock down internal trigger functions
REVOKE ALL ON FUNCTION public.handle_appointment_reminder_reset() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
