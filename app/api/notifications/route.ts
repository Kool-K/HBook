import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(_request: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: notifications, error } = await supabase
    .from('notifications')
    .select('id, appointment_id, title, body, read, sent_at')
    .eq('doctor_id', user.id)
    .order('sent_at', { ascending: false })
    .limit(20)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const list = notifications ?? []
  const unreadCount = list.filter((n) => !n.read).length

  return NextResponse.json({ notifications: list, unreadCount })
}
