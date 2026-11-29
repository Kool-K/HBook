import { createClient } from '@/lib/supabase/server'
import { todayIST, addDaysIST } from '@/lib/utils'
import { DashboardContent } from '@/components/dashboard/dashboard-content'
import type { AppointmentWithPatient } from '@/lib/supabase/types'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const today = todayIST()
  const nextWeek = addDaysIST(7)

  const [
    { data: profile },
    { data: todayData },
    { data: upcomingData },
    { data: contactData },
    { data: overdueData },
  ] = await Promise.all([
    supabase
      .from('doctor_profiles')
      .select('full_name')
      .eq('id', user.id)
      .single(),
    supabase
      .from('appointments')
      .select('*, patient:patients(*)')
      .eq('doctor_id', user.id)
      .eq('appointment_date', today)
      .neq('status', 'cancelled')
      .order('appointment_time', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
    supabase
      .from('appointments')
      .select('*, patient:patients(*)')
      .eq('doctor_id', user.id)
      .gt('appointment_date', today)
      .lte('appointment_date', nextWeek)
      .neq('status', 'cancelled')
      .order('appointment_date', { ascending: true })
      .order('appointment_time', { ascending: true, nullsFirst: false }),
    supabase
      .from('appointments')
      .select('*, patient:patients(*)')
      .eq('doctor_id', user.id)
      .lte('reminder_date', today)
      .in('status', ['scheduled', 'rescheduled'])
      .order('appointment_date', { ascending: true })
      .order('appointment_time', { ascending: true, nullsFirst: false }),
    supabase
      .from('appointments')
      .select('*, patient:patients(*)')
      .eq('doctor_id', user.id)
      .lt('appointment_date', today)
      .in('status', ['scheduled', 'rescheduled', 'contacted'])
      .order('appointment_date', { ascending: true })
      .order('appointment_time', { ascending: true, nullsFirst: false }),
  ])

  return (
    <DashboardContent
      todayAppointments={(todayData ?? []) as unknown as AppointmentWithPatient[]}
      upcomingAppointments={(upcomingData ?? []) as unknown as AppointmentWithPatient[]}
      patientsToContact={(contactData ?? []) as unknown as AppointmentWithPatient[]}
      overdueAppointments={(overdueData ?? []) as unknown as AppointmentWithPatient[]}
      doctorName={profile?.full_name || (user.user_metadata?.full_name as string | undefined)}
    />
  )
}
