-- ============================================================
-- HBook (Hitaayu Book) — Incremental Migration 004
-- Enforce mandatory phone numbers for scheduling appointments:
--   1. Add patients_phone_required CHECK constraint (NOT VALID so
--      any legacy test rows won't break migration; enforced on all
--      new INSERT/UPDATE rows).
--   2. Add doctor_profiles_phone_format CHECK constraint so empty
--      strings cannot be stored in doctor_profiles.phone.
--   3. Update create_appointment_atomic() to strictly require both
--      doctor_profiles.phone and patients.phone before creating any
--      appointment (preserving SECURITY DEFINER, SET search_path = '',
--      and least-privilege EXECUTE grants).
-- ============================================================

-- ─────────────────────────────────────────────
-- 1. Enforce valid non-empty phone on public.patients
-- ─────────────────────────────────────────────
ALTER TABLE public.patients
  DROP CONSTRAINT IF EXISTS patients_phone_required;

ALTER TABLE public.patients
  ADD CONSTRAINT patients_phone_required
  CHECK (
    phone IS NOT NULL
    AND LENGTH(REGEXP_REPLACE(TRIM(phone), '[^0-9]', '', 'g')) >= 10
  ) NOT VALID;

-- Optional: once any legacy test rows have valid phones, you can run:
-- ALTER TABLE public.patients VALIDATE CONSTRAINT patients_phone_required;

-- ─────────────────────────────────────────────
-- 2. Prevent empty/invalid phone on public.doctor_profiles
-- ─────────────────────────────────────────────
ALTER TABLE public.doctor_profiles
  DROP CONSTRAINT IF EXISTS doctor_profiles_phone_nonempty;

ALTER TABLE public.doctor_profiles
  ADD CONSTRAINT doctor_profiles_phone_nonempty
  CHECK (
    phone IS NULL
    OR LENGTH(REGEXP_REPLACE(TRIM(phone), '[^0-9]', '', 'g')) >= 10
  );

-- ─────────────────────────────────────────────
-- 3. Update create_appointment_atomic() to enforce doctor & patient phones
-- ─────────────────────────────────────────────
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
  v_doctor_id     UUID := auth.uid();
  v_doctor_phone  TEXT;
  v_patient_phone TEXT;
  v_next_num      INTEGER;
  v_row           public.appointments%ROWTYPE;
  v_days          INTEGER;
  v_time          TEXT;
BEGIN
  IF v_doctor_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Require valid doctor phone before allowing appointment scheduling
  SELECT phone INTO v_doctor_phone
  FROM public.doctor_profiles
  WHERE id = v_doctor_id;

  IF v_doctor_phone IS NULL OR LENGTH(REGEXP_REPLACE(TRIM(v_doctor_phone), '[^0-9]', '', 'g')) < 10 THEN
    RAISE EXCEPTION 'Doctor phone number is required before scheduling appointments';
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

  -- Lock the patient row, verify ownership, and require valid patient phone
  SELECT phone INTO v_patient_phone
  FROM public.patients
  WHERE id = p_patient_id
    AND doctor_id = v_doctor_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Patient not found or unauthorized';
  END IF;

  IF v_patient_phone IS NULL OR LENGTH(REGEXP_REPLACE(TRIM(v_patient_phone), '[^0-9]', '', 'g')) < 10 THEN
    RAISE EXCEPTION 'Patient phone number is required before scheduling appointments';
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

-- Re-verify least-privilege EXECUTE grants (revoked from PUBLIC and anon)
REVOKE ALL ON FUNCTION public.create_appointment_atomic(UUID, public.followup_type, DATE, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_appointment_atomic(UUID, public.followup_type, DATE, INTEGER, TEXT, TEXT) TO authenticated;
