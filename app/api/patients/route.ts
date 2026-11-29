import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isValidPhone, normalizePhoneInput } from '@/lib/utils'

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const q = request.nextUrl.searchParams.get('q')?.trim() ?? ''

  let query = supabase
    .from('patients')
    .select('*')
    .eq('doctor_id', user.id)
    .order('full_name', { ascending: true })
    .limit(15)

  if (q) {
    const safeQ = q.replace(/[%_]/g, '\\$&')
    query = query.or(`full_name.ilike.%${safeQ}%,phone.ilike.%${safeQ}%`)
  }

  const { data, error } = await query

  if (error) {
    console.error('[GET /api/patients] Database error')
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ patients: data ?? [] })
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { full_name: string; phone?: string; notes?: string; force?: boolean }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const trimmedName = body.full_name?.trim()
  const rawPhone = body.phone?.trim() ?? ''
  const trimmedNotes = body.notes?.trim() || null

  if (!trimmedName) {
    return NextResponse.json({ error: 'Patient name is required' }, { status: 400 })
  }

  if (!isValidPhone(rawPhone)) {
    return NextResponse.json(
      { error: 'A valid patient phone number (at least 10 digits) is required' },
      { status: 400 }
    )
  }

  const trimmedPhone = normalizePhoneInput(rawPhone)

  // Prevent accidental duplicate patients with the same name
  if (!body.force) {
    const { data: existing } = await supabase
      .from('patients')
      .select('*')
      .eq('doctor_id', user.id)
      .ilike('full_name', trimmedName)
      .limit(1)

    if (existing && existing.length > 0) {
      return NextResponse.json(
        {
          error: 'A patient with this name already exists',
          existingPatient: existing[0],
        },
        { status: 409 }
      )
    }
  }

  const { data, error } = await supabase
    .from('patients')
    .insert({
      doctor_id: user.id,
      full_name: trimmedName,
      phone: trimmedPhone,
      notes: trimmedNotes,
    })
    .select()
    .single()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'A patient with this name and phone already exists' },
        { status: 409 }
      )
    }
    console.error('[POST /api/patients] Database error')
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ patient: data }, { status: 201 })
}
