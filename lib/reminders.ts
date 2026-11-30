import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import type {
  AppointmentStatus,
  Database,
  FollowupType,
} from '@/lib/supabase/types'
import {
  todayIST,
  formatDate,
  formatDateWithDay,
  formatTime,
  sortAppointmentsByDateTime,
} from '@/lib/utils'
import {
  isEmailConfigured,
  sendEmail,
  buildFollowupReminderEmail,
  buildTodaysScheduleEmail,
  type EmailAppointmentItem,
} from '@/lib/email'

function createServiceClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function getAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : 'http://localhost:3000')
  )
}

function setupWebPush(): boolean {
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY
  const vapidEmail = process.env.VAPID_EMAIL || 'admin@hbook.app'
  if (!vapidPublic || !vapidPrivate) return false
  webpush.setVapidDetails(
    vapidEmail.startsWith('mailto:') ? vapidEmail : `mailto:${vapidEmail}`,
    vapidPublic,
    vapidPrivate
  )
  return true
}

export async function sendPushToDoctor(
  supabase: SupabaseClient<Database>,
  doctorId: string,
  payload: { title: string; body: string; url: string; tag: string }
): Promise<{ sent: number; failed: number; errors: string[] }> {
  const configured = setupWebPush()
  if (!configured) {
    return { sent: 0, failed: 0, errors: ['VAPID keys not configured'] }
  }

  const { data: subscriptions, error } = await supabase
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth')
    .eq('doctor_id', doctorId)

  if (error || !subscriptions || subscriptions.length === 0) {
    return { sent: 0, failed: 0, errors: [] }
  }

  let sent = 0
  let failed = 0
  const errors: string[] = []
  const bodyStr = JSON.stringify(payload)

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          bodyStr
        )
        sent++
      } catch (err: unknown) {
        failed++
        const pushErr = err as { statusCode?: number; message?: string }
        if (pushErr.statusCode === 410 || pushErr.statusCode === 404) {
          await supabase
            .from('push_subscriptions')
            .delete()
            .eq('endpoint', sub.endpoint)
          errors.push(`Removed expired subscription (${pushErr.statusCode})`)
        } else {
          errors.push(pushErr.message || `Push HTTP ${pushErr.statusCode ?? 'error'}`)
        }
      }
    })
  )

  return { sent, failed, errors }
}

async function getDoctorContact(
  supabase: SupabaseClient<Database>,
  doctorId: string
): Promise<{ email: string | null; fullName: string | null; clinicName: string | null }> {
  let email: string | null = null
  let fullName: string | null = null
  let clinicName: string | null = null

  try {
    const { data: userData } = await supabase.auth.admin.getUserById(doctorId)
    email = userData?.user?.email ?? null
    fullName = (userData?.user?.user_metadata?.full_name as string | undefined) ?? null
  } catch {
    // Continue safely
  }

  try {
    const { data: profile } = await supabase
      .from('doctor_profiles')
      .select('full_name, clinic_name')
      .eq('id', doctorId)
      .single()
    if (profile?.full_name) fullName = profile.full_name
    if (profile?.clinic_name) clinicName = profile.clinic_name
  } catch {
    // Gracefully handle if migration 005 hasn't granted service_role on doctor_profiles yet
  }

  return { email, fullName, clinicName }
}

export async function processDueReminders(options?: {
  doctorId?: string
  appointmentId?: string
  pushOnlyIds?: string[]
}): Promise<{
  processed: number
  pushSent: number
  emailsSent: number
  dateIST: string
  error?: string
}> {
  const supabase = createServiceClient()
  const today = todayIST()

  if (!supabase) {
    return {
      processed: 0,
      pushSent: 0,
      emailsSent: 0,
      dateIST: today,
      error: 'Supabase service role is not configured',
    }
  }

  let apptQuery = supabase
    .from('appointments')
    .select(
      'id, doctor_id, patient_id, followup_number, followup_type, appointment_date, appointment_time, reminder_days, notes, status'
    )
    .in('status', ['scheduled', 'rescheduled'])

  if (options?.doctorId) {
    apptQuery = apptQuery.eq('doctor_id', options.doctorId)
  }
  if (options?.appointmentId) {
    apptQuery = apptQuery.eq('id', options.appointmentId)
  }
  if (options?.pushOnlyIds && options.pushOnlyIds.length > 0) {
    apptQuery = apptQuery.in('id', options.pushOnlyIds)
  } else {
    apptQuery = apptQuery.lte('reminder_date', today)
  }

  const { data: appointments, error: apptError } = await apptQuery

  if (apptError) {
    console.error('[reminders] appointment query error:', apptError.message)
    return {
      processed: 0,
      pushSent: 0,
      emailsSent: 0,
      dateIST: today,
      error: apptError.message,
    }
  }

  if (!appointments || appointments.length === 0) {
    return { processed: 0, pushSent: 0, emailsSent: 0, dateIST: today }
  }

  let dueAppointments = appointments
  if (!options?.pushOnlyIds) {
    const apptIds = appointments.map((a) => a.id)
    const { data: existingLogs } = await supabase
      .from('reminder_log')
      .select('appointment_id')
      .in('appointment_id', apptIds)

    const loggedIds = new Set((existingLogs ?? []).map((r) => r.appointment_id))
    dueAppointments = appointments.filter((a) => !loggedIds.has(a.id))
  }

  if (dueAppointments.length === 0) {
    return { processed: 0, pushSent: 0, emailsSent: 0, dateIST: today }
  }

  const emailReady = isEmailConfigured()
  const appUrl = getAppUrl()
  const doctorCache = new Map<
    string,
    { email: string | null; fullName: string | null; clinicName: string | null }
  >()

  let processed = 0
  let pushSent = 0
  let emailsSent = 0

  for (const appt of dueAppointments) {
    if (!options?.pushOnlyIds) {
      // Claim unique lock in reminder_log first to prevent duplicate sends across concurrent triggers
      const { error: logError } = await supabase.from('reminder_log').insert({
        appointment_id: appt.id,
        sent_at: new Date().toISOString(),
      })

      if (logError) {
        continue
      }
    }

    const dateLabel = formatDate(appt.appointment_date)
    const timeLabel = formatTime(appt.appointment_time)
    const whenText = timeLabel ? `${dateLabel} at ${timeLabel}` : dateLabel
    const notifBody = `Follow-up #${appt.followup_number} scheduled for ${whenText}. Tap to review in HBook.`

    if (!options?.pushOnlyIds) {
      const { error: notifError } = await supabase.from('notifications').insert({
        doctor_id: appt.doctor_id,
        appointment_id: appt.id,
        title: 'Follow-up Reminder',
        body: notifBody,
        read: false,
      })

      if (notifError) {
        console.error('[reminders] notification insert error:', notifError.message)
        // Release lock if in-app notification creation failed
        await supabase.from('reminder_log').delete().eq('appointment_id', appt.id)
        continue
      }
    }

    const pushResult = await sendPushToDoctor(supabase, appt.doctor_id, {
      title: 'HBook Follow-up Reminder',
      body: notifBody,
      url: `/scheduler?appointment=${appt.id}`,
      tag: `hbook-reminder-${appt.id}`,
    })
    pushSent += pushResult.sent

    // Send email notification to doctor's registered email if configured
    if (!options?.pushOnlyIds && emailReady) {
      let doc = doctorCache.get(appt.doctor_id)
      if (!doc) {
        doc = await getDoctorContact(supabase, appt.doctor_id)
        doctorCache.set(appt.doctor_id, doc)
      }
      if (doc.email) {
        let patientName = 'Patient'
        let patientPhone: string | null = null
        try {
          const { data: pat } = await supabase
            .from('patients')
            .select('full_name, phone')
            .eq('id', appt.patient_id)
            .single()
          if (pat?.full_name) patientName = pat.full_name
          if (pat?.phone) patientPhone = pat.phone
        } catch {
          // Safe fallback if migration 005 grants haven't been run yet
        }

        const emailMsg = buildFollowupReminderEmail({
          doctorName: doc.fullName,
          clinicName: doc.clinicName,
          appUrl,
          appointment: {
            id: appt.id,
            patientName,
            patientPhone,
            appointmentDate: appt.appointment_date,
            appointmentTime: appt.appointment_time,
            followupNumber: appt.followup_number,
            followupType: appt.followup_type as FollowupType,
            status: appt.status as AppointmentStatus,
            notes: appt.notes,
            reminderDays: appt.reminder_days,
          },
        })

        const emailRes = await sendEmail({
          to: doc.email,
          replyTo: doc.email,
          ...emailMsg,
        })
        if (emailRes.sent) emailsSent++
      }
    }

    processed++
  }

  return {
    processed,
    pushSent,
    emailsSent,
    dateIST: today,
  }
}

export async function processDailyScheduleDigests(options?: {
  doctorId?: string
  forceSend?: boolean
}): Promise<{
  doctorsNotified: number
  appointmentCount: number
  pushSent: number
  emailsSent: number
  recipientEmail?: string | null
  emailError?: string
  dateIST: string
  error?: string
}> {
  const supabase = createServiceClient()
  const today = todayIST()

  if (!supabase) {
    return {
      doctorsNotified: 0,
      appointmentCount: 0,
      pushSent: 0,
      emailsSent: 0,
      dateIST: today,
      error: 'Supabase service role is not configured',
    }
  }

  let query = supabase
    .from('appointments')
    .select(
      'id, doctor_id, patient_id, followup_number, followup_type, appointment_date, appointment_time, reminder_days, notes, status, created_at'
    )
    .eq('appointment_date', today)
    .neq('status', 'cancelled')

  if (options?.doctorId) {
    query = query.eq('doctor_id', options.doctorId)
  }

  const { data: appts, error } = await query
  if (error || !appts || appts.length === 0) {
    return {
      doctorsNotified: 0,
      appointmentCount: 0,
      pushSent: 0,
      emailsSent: 0,
      dateIST: today,
      ...(error ? { error: error.message } : {}),
    }
  }

  // Group appointments by doctor_id
  const byDoctor = new Map<string, typeof appts>()
  for (const a of appts) {
    const arr = byDoctor.get(a.doctor_id) ?? []
    arr.push(a)
    byDoctor.set(a.doctor_id, arr)
  }

  // Check daily_schedule_log unless forceSend
  const alreadySentDoctors = new Set<string>()
  if (!options?.forceSend) {
    try {
      const { data: logs } = await supabase
        .from('daily_schedule_log')
        .select('doctor_id')
        .eq('schedule_date', today)
      for (const row of logs ?? []) {
        alreadySentDoctors.add(row.doctor_id)
      }
    } catch {
      // Table may not exist if migration 005 hasn't been applied yet
    }
  }

  const appUrl = getAppUrl()
  const emailReady = isEmailConfigured()
  let doctorsNotified = 0
  let pushSent = 0
  let emailsSent = 0
  let lastRecipientEmail: string | null = null
  let lastEmailError: string | undefined

  for (const [docId, docAppts] of byDoctor.entries()) {
    if (!options?.forceSend && alreadySentDoctors.has(docId)) continue

    if (!options?.forceSend) {
      try {
        const { error: logErr } = await supabase
          .from('daily_schedule_log')
          .insert({
            doctor_id: docId,
            schedule_date: today,
            sent_at: new Date().toISOString(),
          })
        if (logErr) continue
      } catch {
        // Proceed gracefully if daily_schedule_log hasn't been migrated yet
      }
    }

    const sorted = sortAppointmentsByDateTime(docAppts)
    const count = sorted.length
    const dateLabel = formatDateWithDay(today)
    const notifTitle = `Today's Schedule — ${formatDate(today)}`
    const notifBody = `You have ${count} patient appointment${count === 1 ? '' : 's'} scheduled today.`

    await supabase.from('notifications').insert({
      doctor_id: docId,
      appointment_id: sorted[0].id,
      title: notifTitle,
      body: notifBody,
      read: false,
    })

    const pushRes = await sendPushToDoctor(supabase, docId, {
      title: `HBook · ${notifTitle}`,
      body: notifBody,
      url: '/dashboard',
      tag: options?.forceSend
        ? `hbook-schedule-${today}-${Date.now()}`
        : `hbook-schedule-${today}`,
    })
    pushSent += pushRes.sent

    if (emailReady) {
      const doc = await getDoctorContact(supabase, docId)
      lastRecipientEmail = doc.email
      if (doc.email) {
        const patientMap = new Map<string, { full_name: string; phone: string | null }>()
        try {
          const patientIds = Array.from(new Set(sorted.map((a) => a.patient_id)))
          const { data: patients } = await supabase
            .from('patients')
            .select('id, full_name, phone')
            .in('id', patientIds)
          for (const p of patients ?? []) {
            patientMap.set(p.id, { full_name: p.full_name, phone: p.phone })
          }
        } catch {
          // Graceful fallback
        }

        const emailItems: EmailAppointmentItem[] = sorted.map((a) => {
          const p = patientMap.get(a.patient_id)
          return {
            id: a.id,
            patientName: p?.full_name ?? 'Patient',
            patientPhone: p?.phone ?? null,
            appointmentDate: a.appointment_date,
            appointmentTime: a.appointment_time,
            followupNumber: a.followup_number,
            followupType: a.followup_type as FollowupType,
            status: a.status as AppointmentStatus,
            notes: a.notes,
            reminderDays: a.reminder_days,
          }
        })

        const emailContent = buildTodaysScheduleEmail({
          doctorName: doc.fullName,
          clinicName: doc.clinicName,
          scheduleDate: today,
          appUrl,
          appointments: emailItems,
        })
        emailContent.subject = `Today's Schedule — ${dateLabel} (${count} appointment${count === 1 ? '' : 's'})`

        const mailRes = await sendEmail({
          to: doc.email,
          replyTo: doc.email,
          ...emailContent,
        })
        if (mailRes.sent) {
          emailsSent++
        } else {
          lastEmailError = mailRes.error
        }
      }
    }

    doctorsNotified++
  }

  return {
    doctorsNotified,
    appointmentCount: appts.length,
    pushSent,
    emailsSent,
    recipientEmail: lastRecipientEmail,
    emailError: lastEmailError,
    dateIST: today,
  }
}

export async function sendTestAlertsForDoctor(doctorId: string): Promise<{
  pushSent: number
  pushFailed: number
  pushDevices: number
  pushErrors: string[]
  emailSent: boolean
  emailConfigured: boolean
  emailError?: string
}> {
  const supabase = createServiceClient()
  if (!supabase) {
    throw new Error('Supabase service role is not configured')
  }

  const { count } = await supabase
    .from('push_subscriptions')
    .select('*', { count: 'exact', head: true })
    .eq('doctor_id', doctorId)

  await supabase.from('notifications').insert({
    doctor_id: doctorId,
    appointment_id: null,
    title: 'HBook Test Notification',
    body: 'Notifications are working on your account!',
    read: false,
  })

  const pushRes = await sendPushToDoctor(supabase, doctorId, {
    title: 'HBook Reminder Test',
    body: 'Notifications are active on this device.',
    url: '/dashboard',
    tag: `hbook-test-${Date.now()}`,
  })

  let emailSent = false
  let emailError: string | undefined
  const emailConfigured = isEmailConfigured()

  if (emailConfigured) {
    const doc = await getDoctorContact(supabase, doctorId)
    if (doc.email) {
      const res = await sendEmail({
        to: doc.email,
        replyTo: doc.email,
        subject: 'HBook · Test Email Notification',
        text: 'Hello Doctor,\n\nYour HBook reminder and daily Today’s Schedule email alerts are active and working.\n\n— HBook Clinic Alerts',
        html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:20px;color:#0F172A;"><h2 style="margin:0 0 8px;">HBook Alerts Active</h2><p style="margin:0;color:#475569;">Your HBook follow-up reminder and daily <strong>Today&apos;s Schedule</strong> emails are configured and delivering cleanly.</p></div>`,
      })
      emailSent = res.sent
      emailError = res.error
    }
  }

  return {
    pushSent: pushRes.sent,
    pushFailed: pushRes.failed,
    pushDevices: count ?? 0,
    pushErrors: pushRes.errors,
    emailSent,
    emailConfigured,
    emailError,
  }
}
