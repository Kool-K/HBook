import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  formatWhatsAppPhone,
  isValidPhone,
  normalizePhoneInput,
} from '@/lib/utils'

interface ImportEntry {
  full_name: string
  phone: string
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { contacts?: ImportEntry[] }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const incoming = Array.isArray(body.contacts) ? body.contacts : []
  if (incoming.length === 0) {
    return NextResponse.json(
      { error: 'No contacts provided for import' },
      { status: 400 }
    )
  }

  if (incoming.length > 500) {
    return NextResponse.json(
      { error: 'Please import at most 500 contacts at a time' },
      { status: 400 }
    )
  }

  // Fetch existing patients for deduplication
  const { data: existingPatients, error: existingErr } = await supabase
    .from('patients')
    .select('id, full_name, phone')
    .eq('doctor_id', user.id)

  if (existingErr) {
    return NextResponse.json({ error: existingErr.message }, { status: 500 })
  }

  const existingPhones = new Set<string>()
  const existingByName = new Map<string, { id: string; phone: string | null }>()

  for (const p of existingPatients ?? []) {
    const waPhone = formatWhatsAppPhone(p.phone)
    if (waPhone) existingPhones.add(waPhone)
    existingByName.set(p.full_name.trim().toLowerCase(), {
      id: p.id,
      phone: p.phone,
    })
  }

  const toInsert: { doctor_id: string; full_name: string; phone: string }[] = []
  let skippedCount = 0
  let updatedCount = 0
  const batchSeenPhones = new Set<string>()

  for (const item of incoming) {
    const name = item.full_name?.trim() ?? ''
    const rawPhone = item.phone?.trim() ?? ''
    if (!name || !isValidPhone(rawPhone)) {
      skippedCount++
      continue
    }

    const canonicalPhone = formatWhatsAppPhone(rawPhone)
    const formattedPhone = normalizePhoneInput(rawPhone) || rawPhone

    if (
      canonicalPhone &&
      (existingPhones.has(canonicalPhone) || batchSeenPhones.has(canonicalPhone))
    ) {
      skippedCount++
      continue
    }

    const nameMatch = existingByName.get(name.toLowerCase())
    if (nameMatch) {
      // Backfill phone if legacy patient had no phone saved
      if (!nameMatch.phone) {
        const { error: upErr } = await supabase
          .from('patients')
          .update({ phone: formattedPhone })
          .eq('id', nameMatch.id)
          .eq('doctor_id', user.id)
        if (!upErr) {
          updatedCount++
          if (canonicalPhone) existingPhones.add(canonicalPhone)
          continue
        }
      }
      skippedCount++
      continue
    }

    if (canonicalPhone) batchSeenPhones.add(canonicalPhone)
    toInsert.push({
      doctor_id: user.id,
      full_name: name,
      phone: formattedPhone,
    })
  }

  let insertedPatients: unknown[] = []
  if (toInsert.length > 0) {
    const { data: inserted, error: insertErr } = await supabase
      .from('patients')
      .insert(toInsert)
      .select()

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 })
    }
    insertedPatients = inserted ?? []
  }

  return NextResponse.json({
    importedCount: insertedPatients.length,
    updatedCount,
    skippedCount,
    patients: insertedPatients,
  })
}
