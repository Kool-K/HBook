import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  processDueReminders,
  processDailyScheduleDigests,
} from '@/lib/reminders'
import { isEmailConfigured } from '@/lib/email'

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

async function handleProcess(request: NextRequest, pushOnlyIds?: string[]) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const reminderResult = await processDueReminders({ pushOnlyIds })
  if (reminderResult.error) {
    return NextResponse.json({ error: reminderResult.error }, { status: 500 })
  }

  const scheduleResult = pushOnlyIds
    ? { doctorsNotified: 0, pushSent: 0, emailsSent: 0 }
    : await processDailyScheduleDigests()

  return NextResponse.json({
    processed: reminderResult.processed,
    pushSent: reminderResult.pushSent + scheduleResult.pushSent,
    emailsSent: reminderResult.emailsSent + scheduleResult.emailsSent,
    dailySchedulesSent: scheduleResult.doctorsNotified,
    dateIST: reminderResult.dateIST,
    emailConfigured: isEmailConfigured(),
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
  return handleProcess(request, pushOnlyIds)
}

// Vercel Cron triggers GET requests
export async function GET(request: NextRequest) {
  return handleProcess(request)
}
