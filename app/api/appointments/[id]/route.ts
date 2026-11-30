import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { normalizeTime, todayIST } from '@/lib/utils'
import { processDueReminders } from '@/lib/reminders'
import type { AppointmentStatus, FollowupType } from '@/lib/supabase/types'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data, error } = await supabase
    .from('appointments')
    .select('*, patient:patients(*)')
    .eq('id', id)
    .eq('doctor_id', user.id)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Also fetch follow-up history for this patient
  const { data: history } = await supabase
    .from('appointments')
    .select('*')
    .eq('patient_id', data.patient_id)
    .eq('doctor_id', user.id)
    .order('followup_number', { ascending: false })

  return NextResponse.json({ appointment: data, history: history ?? [] })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: {
    status?: AppointmentStatus
    followup_type?: FollowupType
    appointment_date?: string
    appointment_time?: string | null
    reminder_days?: number
    notes?: string | null
    rescheduled_from?: string | null
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const updates: {
    status?: AppointmentStatus
    followup_type?: FollowupType
    appointment_date?: string
    appointment_time?: string | null
    reminder_days?: number
    notes?: string | null
    rescheduled_from?: string | null
  } = {}

  if (body.status !== undefined) updates.status = body.status
  if (body.followup_type !== undefined) updates.followup_type = body.followup_type
  if (body.appointment_date !== undefined) updates.appointment_date = body.appointment_date
  if (body.appointment_time !== undefined) {
    const rawTime = body.appointment_time?.trim() || ''
    if (rawTime === '') {
      updates.appointment_time = null
    } else {
      const normalized = normalizeTime(rawTime)
      if (!normalized) {
        return NextResponse.json(
          { error: 'appointment_time must be in valid HH:MM format' },
          { status: 400 }
        )
      }
      updates.appointment_time = normalized
    }
  }
  if (body.reminder_days !== undefined) {
    updates.reminder_days = Math.max(0, Math.min(365, Math.floor(Number(body.reminder_days) || 0)))
  }
  if (body.notes !== undefined) updates.notes = body.notes?.trim() || null
  if (body.rescheduled_from !== undefined) updates.rescheduled_from = body.rescheduled_from

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('appointments')
    .update(updates)
    .eq('id', id)
    .eq('doctor_id', user.id)
    .select('*, patient:patients(*)')
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    console.error('[PATCH /api/appointments/[id]] Database error')
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Trigger reminder immediately if rescheduled/edited to a due reminder_date
  if (
    ['scheduled', 'rescheduled'].includes(data.status) &&
    data.reminder_date &&
    data.reminder_date <= todayIST()
  ) {
    await processDueReminders({
      doctorId: user.id,
      appointmentId: data.id,
    }).catch(() => {})
  }

  return NextResponse.json({ appointment: data })
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Soft delete — preserve follow-up history by marking cancelled
  const { data, error } = await supabase
    .from('appointments')
    .update({ status: 'cancelled' })
    .eq('id', id)
    .eq('doctor_id', user.id)
    .select('*, patient:patients(*)')
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ appointment: data })
}
