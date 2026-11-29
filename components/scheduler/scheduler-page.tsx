'use client'

import { useState, useRef, useEffect } from 'react'
import { AppointmentForm } from './appointment-form'
import { RecentAppointments } from './recent-appointments'
import { AppointmentDetailSheet } from './appointment-detail-sheet'
import type { AppointmentWithPatient, Patient } from '@/lib/supabase/types'

interface SchedulerPageProps {
  editAppointment?: AppointmentWithPatient | null
  inspectAppointment?: AppointmentWithPatient | null
  defaultPatient?: Patient | null
  defaultDate?: string
  doctorPhone?: string | null
}

export function SchedulerPage({
  editAppointment = null,
  inspectAppointment = null,
  defaultPatient = null,
  defaultDate,
  doctorPhone = null,
}: SchedulerPageProps) {
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [inspected, setInspected] = useState<AppointmentWithPatient | null>(
    inspectAppointment
  )
  const formRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setInspected(inspectAppointment)
  }, [inspectAppointment])

  const scrollToForm = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form panel */}
        <div ref={formRef} className="lg:col-span-5">
          <AppointmentForm
            editAppointment={editAppointment}
            defaultPatient={defaultPatient}
            defaultDate={defaultDate}
            initialDoctorPhone={doctorPhone}
            onSuccess={() => setRefreshSignal((s) => s + 1)}
          />
        </div>

        {/* Recent appointments panel */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <RecentAppointments
            refreshSignal={refreshSignal}
            onNewAppointment={scrollToForm}
          />
        </div>
      </div>

      {/* Opened directly from notification deep-link (?appointment=ID) */}
      <AppointmentDetailSheet
        appointment={inspected}
        open={Boolean(inspected)}
        onClose={() => setInspected(null)}
        onUpdate={(updated) => {
          setInspected(updated)
          setRefreshSignal((s) => s + 1)
        }}
      />
    </div>
  )
}
