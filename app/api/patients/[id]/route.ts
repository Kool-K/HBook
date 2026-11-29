import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isValidPhone, normalizePhoneInput } from '@/lib/utils'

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

  const [{ data: patient, error: patientErr }, { data: history, error: histErr }] =
    await Promise.all([
      supabase
        .from('patients')
        .select('*')
        .eq('id', id)
        .eq('doctor_id', user.id)
        .single(),
      supabase
        .from('appointments')
        .select('*')
        .eq('patient_id', id)
        .eq('doctor_id', user.id)
        .order('followup_number', { ascending: false }),
    ])

  if (patientErr) {
    if (patientErr.code === 'PGRST116') {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
    }
    return NextResponse.json({ error: patientErr.message }, { status: 500 })
  }

  if (histErr) {
    return NextResponse.json({ error: histErr.message }, { status: 500 })
  }

  return NextResponse.json({ patient, history: history ?? [] })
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

  let body: { full_name?: string; phone?: string | null; notes?: string | null }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const updates: { full_name?: string; phone?: string | null; notes?: string | null } = {}
  if (body.full_name !== undefined && body.full_name.trim()) {
    updates.full_name = body.full_name.trim()
  }
  if (body.phone !== undefined) {
    const rawPhone = body.phone?.trim() ?? ''
    if (!isValidPhone(rawPhone)) {
      return NextResponse.json(
        { error: 'A valid patient phone number (at least 10 digits) is required' },
        { status: 400 }
      )
    }
    updates.phone = normalizePhoneInput(rawPhone)
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes?.trim() || null
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('patients')
    .update(updates)
    .eq('id', id)
    .eq('doctor_id', user.id)
    .select()
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ patient: data })
}
