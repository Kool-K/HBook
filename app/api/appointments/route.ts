import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isValidPhone, normalizeTime, todayIST } from '@/lib/utils'
import { processDueReminders } from '@/lib/reminders'
import type { FollowupType, AppointmentStatus } from '@/lib/supabase/types'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = request.nextUrl
  const date = searchParams.get('date')
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const patientId = searchParams.get('patient_id')
  const status = searchParams.get('status') as AppointmentStatus | null
  const limit = parseInt(searchParams.get('limit') ?? '500', 10)
  const sortByCreated = searchParams.get('sort') === 'created'

  let query = supabase
    .from('appointments')
    .select('*, patient:patients(*)')
    .eq('doctor_id', user.id)
    .limit(Math.min(Math.max(limit, 1), 1000))

  if (sortByCreated) {
    query = query.order('created_at', { ascending: false })
  } else if (from || to || date) {
    query = query
      .order('appointment_date', { ascending: true })
      .order('appointment_time', { ascending: true, nullsFirst: false })
  } else {
    query = query.order('created_at', { ascending: false })
  }

  if (date) {
    query = query.eq('appointment_date', date)
  }
  if (from) {
    query = query.gte('appointment_date', from)
  }
  if (to) {
    query = query.lte('appointment_date', to)
  }
  if (patientId) {
    query = query.eq('patient_id', patientId)
  }
  if (status) {
    query = query.eq('status', status)
  }

  const { data, error } = await query

  if (error) {
    console.error('[GET /api/appointments] Database error')
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (from || to) {
    return NextResponse.json(data ?? [])
  }

  return NextResponse.json({ appointments: data ?? [] })
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: {
    patient_id: string
    followup_type?: FollowupType
    appointment_date: string
    appointment_time?: string | null
    reminder_days?: number
    notes?: string
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const {
    patient_id,
    followup_type = 'general',
    appointment_date,
    appointment_time,
    reminder_days = 5,
    notes,
  } = body

  if (!patient_id || !appointment_date) {
    return NextResponse.json(
      { error: 'patient_id and appointment_date are required' },
      { status: 400 }
    )
  }

  const rawTime = appointment_time?.trim() || ''
  const normalizedTime = normalizeTime(rawTime)
  if (rawTime && !normalizedTime) {
    return NextResponse.json(
      { error: 'appointment_time must be in valid HH:MM format' },
      { status: 400 }
    )
  }

  // Verify both doctor and patient have valid phone numbers before scheduling
  const [{ data: doctorProfile }, { data: patientRecord }] = await Promise.all([
    supabase.from('doctor_profiles').select('phone').eq('id', user.id).single(),
    supabase
      .from('patients')
      .select('phone')
      .eq('id', patient_id)
      .eq('doctor_id', user.id)
      .single(),
  ])

  if (!isValidPhone(doctorProfile?.phone)) {
    return NextResponse.json(
      { error: 'Please add your doctor phone number in Profile Settings before scheduling appointments.' },
      { status: 400 }
    )
  }

  if (!patientRecord) {
    return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
  }

  if (!isValidPhone(patientRecord.phone)) {
    return NextResponse.json(
      { error: 'Patient phone number is required before scheduling an appointment.' },
      { status: 400 }
    )
  }

  const validReminderDays = Math.max(0, Math.min(365, Math.floor(Number(reminder_days) || 0)))

  // Use atomic server-side DB function (locks patient row to prevent concurrent duplicate numbering)
  const { data: createdRows, error: atomicError } = await supabase.rpc(
    'create_appointment_atomic',
    {
      p_patient_id: patient_id,
      p_followup_type: followup_type,
      p_appointment_date: appointment_date,
      p_reminder_days: validReminderDays,
      p_notes: notes?.trim() || null,
      p_appointment_time: normalizedTime,
    }
  )

  let createdId: string | null = null

  if (atomicError) {
    console.error('[POST /api/appointments] RPC error')
    const status = atomicError.message?.includes('not found') ? 404 : 500
    return NextResponse.json({ error: atomicError.message }, { status })
  } else {
    const firstRow = Array.isArray(createdRows) ? createdRows[0] : createdRows
    createdId = firstRow?.id ?? null
  }

  if (!createdId) {
    return NextResponse.json({ error: 'Failed to create appointment' }, { status: 500 })
  }

  const { data: appointment, error: fetchError } = await supabase
    .from('appointments')
    .select('*, patient:patients(*)')
    .eq('id', createdId)
    .eq('doctor_id', user.id)
    .single()

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 })
  }

  // If the reminder date has already arrived (e.g. tomorrow's visit with 1-day reminder), send immediately
  if (appointment.reminder_date && appointment.reminder_date <= todayIST()) {
    await processDueReminders({
      doctorId: user.id,
      appointmentId: appointment.id,
    }).catch((err) => {
      console.error('[POST /api/appointments] Immediate reminder dispatch failed:', err)
    })
  }

  return NextResponse.json(
    {
      appointment,
      followup_number: appointment.followup_number,
      reminder_date: appointment.reminder_date,
    },
    { status: 201 }
  )
}
