import nodemailer from 'nodemailer'
import {
  formatDateWithDay,
  formatTime,
  FOLLOWUP_TYPE_LABELS,
  STATUS_LABELS,
  formatWhatsAppPhone,
  buildWhatsAppDefaultMessage,
  buildWhatsAppUrl,
  ordinal,
} from '@/lib/utils'
import type { AppointmentStatus, FollowupType } from '@/lib/supabase/types'

export function isEmailConfigured(): boolean {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim())
  const hasSmtp = Boolean(
    process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()
  )
  return hasResend || hasSmtp
}

export function getEmailProviderName(): 'resend' | 'smtp' | null {
  if (process.env.RESEND_API_KEY?.trim()) return 'resend'
  if (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) {
    return 'smtp'
  }
  return null
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export async function sendEmail(params: {
  to: string
  replyTo?: string
  subject: string
  html: string
  text: string
}): Promise<{ sent: boolean; error?: string }> {
  const resendKey = process.env.RESEND_API_KEY?.trim()
  const smtpUser = process.env.SMTP_USER?.trim()
  const smtpPass = process.env.SMTP_PASS?.trim()

  const plainText =
    params.text?.trim() ||
    params.html
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

  if (resendKey) {
    const from =
      process.env.EMAIL_FROM?.trim() || 'HBook Clinic Alerts <onboarding@resend.dev>'
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          reply_to: params.replyTo?.trim() || undefined,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: plainText,
        }),
      })
      if (!res.ok) {
        const errBody = await res.text().catch(() => '')
        console.error('[email/resend] failed:', res.status, errBody)
        return { sent: false, error: `Resend HTTP ${res.status}` }
      }
      return { sent: true }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Resend request error'
      console.error('[email/resend] error:', msg)
      return { sent: false, error: msg }
    }
  }

  if (smtpUser && smtpPass) {
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com'
    const port = parseInt(process.env.SMTP_PORT?.trim() || '465', 10)
    // Match sender account identity cleanly to reduce Gmail spam scoring
    const from = `"HBook Clinic Alerts" <${smtpUser}>`
    const replyTo = params.replyTo?.trim() || smtpUser

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      })
      await transporter.sendMail({
        from,
        replyTo,
        to: params.to,
        subject: params.subject,
        text: plainText,
        html: params.html,
      })
      return { sent: true }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SMTP error'
      console.error('[email/smtp] error:', msg)
      return { sent: false, error: msg }
    }
  }

  return { sent: false, error: 'Email credentials not configured' }
}

export interface EmailAppointmentItem {
  id: string
  patientName: string
  patientPhone: string | null
  appointmentDate: string
  appointmentTime: string | null
  followupNumber: number
  followupType: FollowupType
  status: AppointmentStatus
  notes: string | null
  reminderDays: number
}

export function buildFollowupReminderEmail(params: {
  doctorName?: string | null
  clinicName?: string | null
  appUrl: string
  appointment: EmailAppointmentItem
}): { subject: string; html: string; text: string } {
  const { doctorName, clinicName, appUrl, appointment } = params
  const dateLabel = formatDateWithDay(appointment.appointmentDate)
  const timeLabel = formatTime(appointment.appointmentTime)
  const when = timeLabel ? `${dateLabel} at ${timeLabel}` : dateLabel
  const typeLabel =
    FOLLOWUP_TYPE_LABELS[appointment.followupType] ?? appointment.followupType
  const clinic = clinicName?.trim() || 'Saylee (Hitaayu) Ayurvedic Clinic'
  const greeting = doctorName?.trim() ? `Hello ${doctorName.trim()},` : 'Hello Doctor,'
  const waPhone = formatWhatsAppPhone(appointment.patientPhone)
  const waUrl = waPhone
    ? buildWhatsAppUrl(
        waPhone,
        buildWhatsAppDefaultMessage(
          appointment.appointmentDate,
          appointment.appointmentTime
        )
      )
    : null

  const subject = `HBook Follow-up Reminder: ${appointment.patientName} (${dateLabel})`
  const detailUrl = `${appUrl.replace(/\/$/, '')}/scheduler?appointment=${appointment.id}`

  const text = [
    greeting,
    '',
    `Reminder for ${clinic}:`,
    `Patient: ${appointment.patientName}`,
    `Phone: ${appointment.patientPhone || 'Not provided'}`,
    `Follow-up: #${appointment.followupNumber} (${ordinal(appointment.followupNumber)}) — ${typeLabel}`,
    `Scheduled: ${when}`,
    appointment.notes ? `Notes: ${appointment.notes}` : '',
    '',
    `Review in HBook: ${detailUrl}`,
    waUrl ? `Send WhatsApp: ${waUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#F8FAFC; padding:24px; color:#0F172A;">
    <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:16px; overflow:hidden;">
      <div style="background:#2563EB; padding:20px 24px; color:#FFFFFF;">
        <div style="font-size:12px; opacity:0.85; text-transform:uppercase; letter-spacing:0.06em;">HBook · ${escapeHtml(clinic)}</div>
        <h2 style="margin:6px 0 0; font-size:18px; font-weight:700;">Follow-up Reminder</h2>
      </div>
      <div style="padding:24px; font-size:14px; line-height:1.55;">
        <p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>
        <p style="margin:0 0 16px; color:#475569;">A scheduled patient follow-up reminder is due for review:</p>
        <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:16px; margin-bottom:20px;">
          <div style="font-size:16px; font-weight:700; color:#0F172A;">${escapeHtml(appointment.patientName)}</div>
          <div style="margin-top:4px; color:#2563EB; font-weight:600;">Follow-up #${appointment.followupNumber} · ${escapeHtml(typeLabel)}</div>
          <div style="margin-top:8px; color:#0F172A;"><strong>When:</strong> ${escapeHtml(when)}</div>
          ${
            appointment.patientPhone
              ? `<div style="margin-top:4px; color:#0F172A;"><strong>Phone:</strong> ${escapeHtml(appointment.patientPhone)}</div>`
              : ''
          }
          ${
            appointment.notes
              ? `<div style="margin-top:8px; padding-top:8px; border-top:1px solid #E2E8F0; color:#475569;"><strong>Notes:</strong> ${escapeHtml(appointment.notes)}</div>`
              : ''
          }
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <a href="${detailUrl}" style="display:inline-block; background:#2563EB; color:#FFFFFF; text-decoration:none; padding:10px 18px; border-radius:10px; font-weight:600; font-size:13px;">Open in HBook</a>
          ${
            waUrl
              ? `<a href="${waUrl}" style="display:inline-block; background:#059669; color:#FFFFFF; text-decoration:none; padding:10px 18px; border-radius:10px; font-weight:600; font-size:13px; margin-left:8px;">Send WhatsApp</a>`
              : ''
          }
        </div>
      </div>
    </div>
  </div>`

  return { subject, html, text }
}

export function buildTodaysScheduleEmail(params: {
  doctorName?: string | null
  clinicName?: string | null
  scheduleDate: string
  appUrl: string
  appointments: EmailAppointmentItem[]
}): { subject: string; html: string; text: string } {
  const { doctorName, clinicName, scheduleDate, appUrl, appointments } = params
  const dateLabel = formatDateWithDay(scheduleDate)
  const clinic = clinicName?.trim() || 'Saylee (Hitaayu) Ayurvedic Clinic'
  const greeting = doctorName?.trim() ? `Good morning ${doctorName.trim()},` : 'Good morning Doctor,'
  const countText = `${appointments.length} appointment${appointments.length === 1 ? '' : 's'}`
  const subject = `Today's Schedule — ${dateLabel} (${countText})`
  const dashUrl = `${appUrl.replace(/\/$/, '')}/dashboard`

  const rowsText = appointments.map((a, i) => {
    const t = formatTime(a.appointmentTime) || 'Time not set'
    const typeLabel = FOLLOWUP_TYPE_LABELS[a.followupType] ?? a.followupType
    return `${i + 1}. ${t} — ${a.patientName} (#${a.followupNumber}, ${typeLabel}) · ${a.patientPhone || 'No phone'} [${STATUS_LABELS[a.status]}]`
  })

  const text = [
    greeting,
    '',
    `Here is Today's Schedule for ${clinic} (${dateLabel}):`,
    '',
    ...rowsText,
    '',
    `View full schedule in HBook: ${dashUrl}`,
  ].join('\n')

  const rowsHtml = appointments
    .map((a) => {
      const t = formatTime(a.appointmentTime) || 'Any time'
      const typeLabel = FOLLOWUP_TYPE_LABELS[a.followupType] ?? a.followupType
      const waPhone = formatWhatsAppPhone(a.patientPhone)
      const waUrl = waPhone
        ? buildWhatsAppUrl(
            waPhone,
            buildWhatsAppDefaultMessage(a.appointmentDate, a.appointmentTime)
          )
        : null
      return `
        <tr>
          <td style="padding:10px 12px; border-bottom:1px solid #E2E8F0; font-weight:600; color:#2563EB; white-space:nowrap;">${escapeHtml(t)}</td>
          <td style="padding:10px 12px; border-bottom:1px solid #E2E8F0;">
            <div style="font-weight:600; color:#0F172A;">${escapeHtml(a.patientName)}</div>
            <div style="font-size:12px; color:#64748B;">Follow-up #${a.followupNumber} · ${escapeHtml(typeLabel)}</div>
            ${a.notes ? `<div style="font-size:12px; color:#475569; margin-top:2px; font-style:italic;">${escapeHtml(a.notes)}</div>` : ''}
          </td>
          <td style="padding:10px 12px; border-bottom:1px solid #E2E8F0; font-size:13px; color:#0F172A;">
            ${a.patientPhone ? escapeHtml(a.patientPhone) : '—'}
            ${waUrl ? `<div><a href="${waUrl}" style="font-size:11px; color:#059669; text-decoration:none; font-weight:600;">WhatsApp →</a></div>` : ''}
          </td>
          <td style="padding:10px 12px; border-bottom:1px solid #E2E8F0; font-size:12px; font-weight:600; color:#475569;">${escapeHtml(STATUS_LABELS[a.status])}</td>
        </tr>`
    })
    .join('')

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#F8FAFC; padding:24px; color:#0F172A;">
    <div style="max-width:680px; margin:0 auto; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:16px; overflow:hidden;">
      <div style="background:#2563EB; padding:20px 24px; color:#FFFFFF;">
        <div style="font-size:12px; opacity:0.85; text-transform:uppercase; letter-spacing:0.06em;">HBook · ${escapeHtml(clinic)}</div>
        <h2 style="margin:6px 0 0; font-size:19px; font-weight:700;">Today&apos;s Schedule — ${escapeHtml(dateLabel)}</h2>
        <div style="margin-top:4px; font-size:13px; opacity:0.9;">${escapeHtml(countText)} scheduled</div>
      </div>
      <div style="padding:20px 24px;">
        <p style="margin:0 0 16px; font-size:14px;">${escapeHtml(greeting)}</p>
        <table style="width:100%; border-collapse:collapse; font-size:13px;">
          <thead>
            <tr style="background:#F8FAFC; text-align:left; font-size:11px; text-transform:uppercase; color:#64748B;">
              <th style="padding:8px 12px; border-bottom:1px solid #E2E8F0;">Time</th>
              <th style="padding:8px 12px; border-bottom:1px solid #E2E8F0;">Patient</th>
              <th style="padding:8px 12px; border-bottom:1px solid #E2E8F0;">Contact</th>
              <th style="padding:8px 12px; border-bottom:1px solid #E2E8F0;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
        <div style="margin-top:20px;">
          <a href="${dashUrl}" style="display:inline-block; background:#2563EB; color:#FFFFFF; text-decoration:none; padding:10px 18px; border-radius:10px; font-weight:600; font-size:13px;">Open Dashboard in HBook</a>
        </div>
      </div>
    </div>
  </div>`

  return { subject, html, text }
}
