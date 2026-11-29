import { createClient } from '@/lib/supabase/server'
import { SchedulerPage } from '@/components/scheduler/scheduler-page'
import type { AppointmentWithPatient, Patient } from '@/lib/supabase/types'

interface SchedulerRouteProps {
  searchParams: Promise<{
    edit?: string
    appointment?: string
    patient?: string
    date?: string
  }>
}

export default async function SchedulerRoute({ searchParams }: SchedulerRouteProps) {
  const params = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  let editAppointment: AppointmentWithPatient | null = null
  let inspectAppointment: AppointmentWithPatient | null = null
  let defaultPatient: Patient | null = null

  if (params.edit) {
    const { data } = await supabase
      .from('appointments')
      .select('*, patient:patients(*)')
      .eq('id', params.edit)
      .eq('doctor_id', user.id)
      .single()
    if (data) {
      editAppointment = data as unknown as AppointmentWithPatient
    }
  }

  if (params.appointment) {
    const { data } = await supabase
      .from('appointments')
      .select('*, patient:patients(*)')
      .eq('id', params.appointment)
      .eq('doctor_id', user.id)
      .single()
    if (data) {
      inspectAppointment = data as unknown as AppointmentWithPatient
    }
  }

  if (params.patient) {
    const { data } = await supabase
      .from('patients')
      .select('*')
      .eq('id', params.patient)
      .eq('doctor_id', user.id)
      .single()
    if (data) {
      defaultPatient = data as Patient
    }
  }

  const [{ data: profile }] = await Promise.all([
    supabase
      .from('doctor_profiles')
      .select('phone')
      .eq('id', user.id)
      .single(),
  ])

  return (
    <SchedulerPage
      editAppointment={editAppointment}
      inspectAppointment={inspectAppointment}
      defaultPatient={defaultPatient}
      defaultDate={params.date}
      doctorPhone={profile?.phone ?? null}
    />
  )
}
