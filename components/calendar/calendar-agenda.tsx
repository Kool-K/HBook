'use client'

import { useMemo } from 'react'
import { format, parseISO } from 'date-fns'
import { CalendarX, ChevronRight, Clock } from 'lucide-react'
import { WhatsAppButton } from '@/components/scheduler/whatsapp-dialog'
import {
  cn,
  STATUS_COLORS,
  STATUS_LABELS,
  FOLLOWUP_TYPE_LABELS,
  formatTime,
  sortAppointmentsByDateTime,
  ordinal,
  todayIST,
} from '@/lib/utils'
import type { AppointmentWithPatient } from '@/lib/supabase/types'

interface Props {
  appointments: AppointmentWithPatient[]
  onSelectAppointment: (appt: AppointmentWithPatient) => void
}

export default function CalendarAgenda({
  appointments,
  onSelectAppointment,
}: Props) {
  const todayStr = todayIST()

  const groups = useMemo(() => {
    const map: Record<string, AppointmentWithPatient[]> = {}
    for (const a of appointments) {
      if (!map[a.appointment_date]) map[a.appointment_date] = []
      map[a.appointment_date].push(a)
    }
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => [date, sortAppointmentsByDateTime(list)] as const)
  }, [appointments])

  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-[#64748B]">
        <CalendarX className="w-12 h-12 mb-3 opacity-40" />
        <p className="text-sm font-semibold text-[#0F172A]">
          No appointments found
        </p>
        <p className="text-xs mt-1">
          Select a different month or schedule a follow-up
        </p>
      </div>
    )
  }

  return (
    <div className="divide-y divide-[#E2E8F0]">
      {groups.map(([date, appts]) => {
        const parsedDate = parseISO(date)
        const isCurrent = date === todayStr
        return (
          <div key={date}>
            {/* Date header */}
            <div
              className={cn(
                'sticky top-0 z-10 px-4 py-2.5 flex items-center gap-3 border-b border-[#E2E8F0]',
                isCurrent ? 'bg-[#EFF6FF]' : 'bg-[#F8FAFC]'
              )}
            >
              <div className="flex flex-col items-center w-9">
                <span className="text-[11px] font-medium text-[#64748B] uppercase leading-none">
                  {format(parsedDate, 'EEE')}
                </span>
                <span
                  className={cn(
                    'w-8 h-8 flex items-center justify-center rounded-full text-sm font-bold mt-0.5',
                    isCurrent ? 'bg-[#2563EB] text-white' : 'text-[#0F172A]'
                  )}
                >
                  {format(parsedDate, 'd')}
                </span>
              </div>
              <div>
                <span className="text-sm font-semibold text-[#0F172A]">
                  {format(parsedDate, 'MMMM yyyy')}
                </span>
                <span className="ml-2 text-xs text-[#64748B]">
                  {appts.length} appointment{appts.length > 1 ? 's' : ''}
                </span>
              </div>
            </div>

            {/* Appointments */}
            <div className="divide-y divide-gray-100">
              {appts.map((appt) => (
                <div
                  key={appt.id}
                  className="px-4 py-3.5 hover:bg-gray-50 transition-colors flex items-center gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onSelectAppointment(appt)}
                    className="flex-1 min-w-0 text-left flex items-center gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-[#0F172A] truncate">
                          {appt.patient.full_name}
                        </span>
                        {appt.appointment_time && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#2563EB] shrink-0">
                            <Clock className="w-3 h-3" />
                            {formatTime(appt.appointment_time)}
                          </span>
                        )}
                        <span
                          className={cn(
                            'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium shrink-0',
                            STATUS_COLORS[appt.status]
                          )}
                        >
                          {STATUS_LABELS[appt.status]}
                        </span>
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">
                        {ordinal(appt.followup_number)} follow-up ·{' '}
                        {FOLLOWUP_TYPE_LABELS[appt.followup_type]}
                      </div>
                    </div>
                  </button>

                  {appt.status !== 'cancelled' && (
                    <WhatsAppButton
                      appointment={appt}
                      variant="chip"
                      hideIfNoPhone
                      className="shrink-0"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectAppointment(appt)}
                    className="p-1 text-gray-300 hover:text-gray-500 shrink-0"
                    aria-label="Open appointment details"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
