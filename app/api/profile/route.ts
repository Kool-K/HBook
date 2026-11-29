import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isValidPhone, normalizePhoneInput } from '@/lib/utils'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: profile, error } = await supabase
    .from('doctor_profiles')
    .select('id, full_name, clinic_name, phone, created_at, updated_at')
    .eq('id', user.id)
    .single()

  if (error && error.code !== 'PGRST116') {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    profile: profile ?? {
      id: user.id,
      full_name: (user.user_metadata?.full_name as string | undefined) ?? '',
      clinic_name: null,
      phone: (user.user_metadata?.phone as string | undefined) ?? null,
    },
    email: user.email ?? null,
  })
}

export async function PATCH(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: {
    full_name?: string | null
    clinic_name?: string | null
    phone?: string | null
  }

  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const fullName = body.full_name !== undefined ? (body.full_name?.trim() || null) : undefined
  const clinicName = body.clinic_name !== undefined ? (body.clinic_name?.trim() || null) : undefined
  const rawPhone = body.phone?.trim() ?? ''

  if (body.phone !== undefined && !isValidPhone(rawPhone)) {
    return NextResponse.json(
      { error: 'A valid doctor phone number (at least 10 digits) is required' },
      { status: 400 }
    )
  }

  const phone = body.phone !== undefined ? normalizePhoneInput(rawPhone) : undefined

  const payload: {
    id: string
    full_name?: string | null
    clinic_name?: string | null
    phone?: string | null
  } = { id: user.id }

  if (fullName !== undefined) payload.full_name = fullName
  if (clinicName !== undefined) payload.clinic_name = clinicName
  if (phone !== undefined) payload.phone = phone

  const { data: profile, error } = await supabase
    .from('doctor_profiles')
    .upsert(payload, { onConflict: 'id' })
    .select('id, full_name, clinic_name, phone, created_at, updated_at')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Keep auth user metadata synced silently when possible
  await supabase.auth
    .updateUser({
      data: {
        ...(fullName !== undefined ? { full_name: fullName ?? '' } : {}),
        ...(phone !== undefined ? { phone: phone ?? '' } : {}),
      },
    })
    .catch(() => {})

  return NextResponse.json({ profile })
}
