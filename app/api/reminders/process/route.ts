import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { formatDate, formatTime } from '@/lib/utils'
import type { Database } from '@/lib/supabase/types'

function getTodayIST(): string {
  const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000)
  return nowIST.toISOString().slice(0, 10)
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) {
    timingSafeEqual(bufA, bufA)
    return false
  }
  return timingSafeEqual(bufA, bufB)
}

function isAuthorized(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization') ?? ''
  const match = authHeader.match(/^Bearer\s+(.+)$/i)
  if (!match) return false

  const token = match[1].trim()
  if (!token) return false

  const reminderSecret = process.env.REMINDER_SECRET
  const cronSecret = process.env.CRON_SECRET

  const matchesReminder = Boolean(reminderSecret && safeCompare(token, reminderSecret))
  const matchesCron = Boolean(cronSecret && safeCompare(token, cronSecret))

  return matchesReminder || matchesCron
}

async function processReminders(request: NextRequest, pushOnlyIds?: string[]) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: 'Supabase service-role environment variables are not configured' },
      { status: 500 }
    )
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey)

  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY
  const vapidEmail = process.env.VAPID_EMAIL || 'admin@hbook.app'
  const webPushConfigured = Boolean(vapidPublic && vapidPrivate)

  if (webPushConfigured && vapidPublic && vapidPrivate) {
    webpush.setVapidDetails(
      vapidEmail.startsWith('mailto:') ? vapidEmail : `mailto:${vapidEmail}`,
      vapidPublic,
      vapidPrivate
    )
  }

  const todayIST = getTodayIST()

  // Fetch appointments that are due on or before today IST and still awaiting contact
  let apptQuery = supabase
    .from('appointments')
    .select('id, doctor_id, appointment_date, appointment_time')
    .in('status', ['scheduled', 'rescheduled'])

  if (pushOnlyIds && pushOnlyIds.length > 0) {
    apptQuery = apptQuery.in('id', pushOnlyIds)
  } else {
    apptQuery = apptQuery.lte('reminder_date', todayIST)
  }

  const { data: appointments, error: apptError } = await apptQuery

  if (apptError) {
    console.error('[reminders/process] appointment query error')
    return NextResponse.json({ error: apptError.message }, { status: 500 })
  }

  if (!appointments || appointments.length === 0) {
    return NextResponse.json({ processed: 0, dateIST: todayIST })
  }

  // Fetch already logged appointment IDs to prevent duplicate notifications
  let dueAppointments = appointments
  if (!pushOnlyIds) {
    const apptIds = appointments.map((a) => a.id)
    const { data: existingLogs } = await supabase
      .from('reminder_log')
      .select('appointment_id')
      .in('appointment_id', apptIds)

    const loggedIds = new Set((existingLogs ?? []).map((r) => r.appointment_id))
    dueAppointments = appointments.filter((a) => !loggedIds.has(a.id))
  }

  if (dueAppointments.length === 0) {
    return NextResponse.json({ processed: 0, dateIST: todayIST })
  }

  let processed = 0
  let pushSent = 0

  for (const appointment of dueAppointments) {
    const { doctor_id, id: appointment_id, appointment_date, appointment_time } = appointment
    const dateLabel = formatDate(appointment_date)
    const timeLabel = formatTime(appointment_time)
    const whenText = timeLabel ? `${dateLabel} at ${timeLabel}` : dateLabel
    const notifBody = `Patient follow-up scheduled for ${whenText}. Review in HBook.`

    if (!pushOnlyIds) {
      // 1. Create privacy-conscious in-app notification record (no patient PII)
      const { error: notifError } = await supabase.from('notifications').insert({
        doctor_id,
        appointment_id,
        title: 'Follow-up reminder',
        body: notifBody,
        read: false,
      })

      if (notifError) {
        console.error('[reminders/process] notification insert error')
        continue
      }

      // 2. Log reminder to prevent duplicate notifications
      const { error: logError } = await supabase.from('reminder_log').insert({
        appointment_id,
        sent_at: new Date().toISOString(),
      })

      if (logError) {
        // Unique constraint violation means another worker already processed it
        continue
      }
    }

    // 3. Send Web Push notification if VAPID is configured
    if (webPushConfigured) {
      const { data: subscriptions } = await supabase
        .from('push_subscriptions')
        .select('endpoint, p256dh, auth')
        .eq('doctor_id', doctor_id)

      if (subscriptions && subscriptions.length > 0) {
        const payload = JSON.stringify({
          title: 'HBook Reminder',
          body: notifBody,
          url: `/scheduler?appointment=${appointment_id}`,
          tag: `hbook-reminder-${appointment_id}`,
        })

        await Promise.allSettled(
          subscriptions.map(async (sub) => {
            try {
              await webpush.sendNotification(
                {
                  endpoint: sub.endpoint,
                  keys: { p256dh: sub.p256dh, auth: sub.auth },
                },
                payload
              )
              pushSent++
            } catch (err: unknown) {
              const pushErr = err as { statusCode?: number }
              if (pushErr.statusCode === 410 || pushErr.statusCode === 404) {
                await supabase
                  .from('push_subscriptions')
                  .delete()
                  .eq('endpoint', sub.endpoint)
              }
            }
          })
        )
      }
    }

    processed++
  }

  return NextResponse.json({
    processed,
    pushSent,
    dateIST: todayIST,
    webPushConfigured,
  })
}

export async function POST(request: NextRequest) {
  let pushOnlyIds: string[] | undefined
  try {
    const body = await request.json()
    if (body?.pushOnly && Array.isArray(body.appointmentIds)) {
      pushOnlyIds = body.appointmentIds
    }
  } catch {
    // Empty body is fine
  }
  return processReminders(request, pushOnlyIds)
}

// Vercel Cron triggers GET requests
export async function GET(request: NextRequest) {
  return processReminders(request)
}
