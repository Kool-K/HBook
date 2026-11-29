// Supabase Edge Function: process-reminders
// Processes daily appointment follow-up reminders in Asia/Kolkata timezone.
// Deploy with: supabase functions deploy process-reminders

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function getTodayIST(): string {
  const now = new Date()
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000
  return new Date(istMs).toISOString().slice(0, 10)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const reminderSecret = Deno.env.get('REMINDER_SECRET')
  const authHeader = req.headers.get('authorization') ?? ''
  const token = authHeader.replace(/^Bearer\s+/i, '').trim()

  if (!reminderSecret || token !== reminderSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const supabase = createClient(supabaseUrl, serviceKey)

  const todayIST = getTodayIST()

  // Fetch already logged appointment IDs
  const { data: existingLogs } = await supabase
    .from('reminder_log')
    .select('appointment_id')

  const alreadySentIds = new Set(
    (existingLogs ?? []).map((row: { appointment_id: string }) => row.appointment_id)
  )

  // Fetch appointments due for reminder today (or earlier if missed) that are still scheduled/rescheduled
  const { data: appointments, error: apptError } = await supabase
    .from('appointments')
    .select('id, doctor_id')
    .lte('reminder_date', todayIST)
    .in('status', ['scheduled', 'rescheduled'])

  if (apptError) {
    return new Response(JSON.stringify({ error: apptError.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const dueAppointments = (appointments ?? []).filter(
    (a: { id: string }) => !alreadySentIds.has(a.id)
  )

  let processed = 0
  const appUrl = Deno.env.get('HBOOK_APP_URL')

  // If HBOOK_APP_URL is configured, delegate web-push delivery to the Next.js API or trigger inbox notifications directly
  for (const appt of dueAppointments) {
    const { error: notifError } = await supabase.from('notifications').insert({
      doctor_id: appt.doctor_id,
      appointment_id: appt.id,
      title: 'Follow-up reminder',
      body: 'You have a patient follow-up to review in HBook.',
      read: false,
    })

    if (notifError) continue

    await supabase.from('reminder_log').insert({
      appointment_id: appt.id,
      sent_at: new Date().toISOString(),
    })

    processed++
  }

  // Optionally trigger Next.js web-push endpoint if configured
  if (appUrl && dueAppointments.length > 0) {
    try {
      await fetch(`${appUrl.replace(/\/$/, '')}/api/reminders/process`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${reminderSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ pushOnly: true, appointmentIds: dueAppointments.map((a: { id: string }) => a.id) }),
      })
    } catch (err) {
      console.error('Push relay warning:', err)
    }
  }

  return new Response(JSON.stringify({ processed, dateIST: todayIST }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
