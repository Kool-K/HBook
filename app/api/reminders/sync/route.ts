import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  processDueReminders,
  processDailyScheduleDigests,
  sendTestAlertsForDoctor,
} from '@/lib/reminders'
import { getEmailProviderName, isEmailConfigured } from '@/lib/email'

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { count } = await supabase
    .from('push_subscriptions')
    .select('*', { count: 'exact', head: true })
    .eq('doctor_id', user.id)

  return NextResponse.json({
    pushDevices: count ?? 0,
    emailConfigured: isEmailConfigured(),
    emailProvider: getEmailProviderName(),
    registeredEmail: user.email ?? null,
  })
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

  let body: { action?: 'sync' | 'test' | 'schedule' } = {}
  try {
    body = await request.json()
  } catch {
    // Default action is sync
  }

  const action = body.action ?? 'sync'

  if (action === 'test') {
    const testResult = await sendTestAlertsForDoctor(user.id)
    return NextResponse.json(testResult)
  }

  if (action === 'schedule') {
    const scheduleResult = await processDailyScheduleDigests({
      doctorId: user.id,
      forceSend: true,
    })
    return NextResponse.json({
      ...scheduleResult,
      emailConfigured: isEmailConfigured(),
    })
  }

  // Default: sync any due reminders + today's daily schedule digest if not yet sent today
  const [remRes, schedRes] = await Promise.all([
    processDueReminders({ doctorId: user.id }),
    processDailyScheduleDigests({ doctorId: user.id }),
  ])

  return NextResponse.json({
    dueProcessed: remRes.processed,
    scheduleSent: schedRes.doctorsNotified > 0,
    pushSent: remRes.pushSent + schedRes.pushSent,
    emailsSent: remRes.emailsSent + schedRes.emailsSent,
    emailConfigured: isEmailConfigured(),
  })
}
