-- ============================================================
-- HBook (Hitaayu Book) — Incremental Migration 003
-- Features:
--   1. appointment_time slot support on public.appointments
--   2. Updated create_appointment_atomic() with p_appointment_time
--   3. doctor phone column on public.doctor_profiles + handle_new_user()
-- Safe to run after 001_initial_schema.sql. Preserves all RLS,
-- triggers, and least-privilege grants.
-- ============================================================

-- ─────────────────────────────────────────────
-- 1. Add appointment_time to public.appointments
-- ─────────────────────────────────────────────
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS appointment_time TEXT;

-- Validate 24-hour HH:MM format when provided (nullable for existing rows)
DO $$ BEGIN
  ALTER TABLE public.appointments
    ADD CONSTRAINT appointment_time_format
    CHECK (
      appointment_time IS NULL
      OR appointment_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS appointments_doctor_date_time_idx
  ON public.appointments(doctor_id, appointment_date, appointment_time);

-- ─────────────────────────────────────────────
-- 2. Add phone to public.doctor_profiles & update signup trigger
-- ─────────────────────────────────────────────
ALTER TABLE public.doctor_profiles
  ADD COLUMN IF NOT EXISTS phone TEXT;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.doctor_profiles (id, full_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '')
  )
  ON CONFLICT (id) DO UPDATE
    SET
      full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.doctor_profiles.full_name),
      phone = COALESCE(EXCLUDED.phone, public.doctor_profiles.phone);
  RETURN NEW;
END;
$$;

-- Keep trigger attached cleanly and restrict direct EXECUTE on trigger function
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- ─────────────────────────────────────────────
-- 3. Update create_appointment_atomic() to accept p_appointment_time
-- ─────────────────────────────────────────────
-- Drop old 5-argument signature first to avoid overloaded duplicates
DROP FUNCTION IF EXISTS public.create_appointment_atomic(UUID, public.followup_type, DATE, INTEGER, TEXT);
DROP FUNCTION IF EXISTS public.create_appointment_atomic(UUID, public.followup_type, DATE, INTEGER, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.create_appointment_atomic(
  p_patient_id       UUID,
  p_followup_type    public.followup_type DEFAULT 'general',
  p_appointment_date DATE DEFAULT CURRENT_DATE,
  p_reminder_days    INTEGER DEFAULT 5,
  p_notes            TEXT DEFAULT NULL,
  p_appointment_time TEXT DEFAULT NULL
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
  v_time      TEXT;
BEGIN
  IF v_doctor_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Validate reminder_days range
  v_days := COALESCE(p_reminder_days, 5);
  IF v_days < 0 OR v_days > 365 THEN
    RAISE EXCEPTION 'reminder_days must be between 0 and 365';
  END IF;

  -- Normalize and validate optional appointment_time (HH:MM)
  v_time := NULLIF(TRIM(COALESCE(p_appointment_time, '')), '');
  IF v_time IS NOT NULL AND v_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'appointment_time must be in HH:MM 24-hour format';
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
    appointment_time,
    reminder_days,
    notes,
    status
  ) VALUES (
    v_doctor_id,
    p_patient_id,
    v_next_num,
    COALESCE(p_followup_type, 'general'::public.followup_type),
    COALESCE(p_appointment_date, CURRENT_DATE),
    v_time,
    v_days,
    p_notes,
    'scheduled'::public.appointment_status
  )
  RETURNING * INTO v_row;

  RETURN NEXT v_row;
END;
$$;

-- Enforce least-privilege EXECUTE grants (revoked from PUBLIC and anon)
REVOKE ALL ON FUNCTION public.create_appointment_atomic(UUID, public.followup_type, DATE, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_appointment_atomic(UUID, public.followup_type, DATE, INTEGER, TEXT, TEXT) TO authenticated;
