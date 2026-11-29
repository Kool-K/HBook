'use client'

import { useState, useMemo, useEffect } from 'react'
import {
  format,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  parseISO,
} from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  cn,
  STATUS_COLORS,
  STATUS_CALENDAR_BOX,
  FOLLOWUP_TYPE_LABELS,
  formatTime,
  formatTimeShort,
  sortAppointmentsByDateTime,
  ordinal,
  todayIST,
} from '@/lib/utils'
import type { AppointmentWithPatient } from '@/lib/supabase/types'

interface Props {
  currentMonth: Date
  appointments: AppointmentWithPatient[]
  onSelectDate: (date: string) => void
  onSelectAppointment?: (appt: AppointmentWithPatient) => void
}

export default function CalendarWeek({
  currentMonth,
  appointments,
  onSelectDate,
  onSelectAppointment,
}: Props) {
  const todayStr = todayIST()
  const [weekStart, setWeekStart] = useState(() =>
    startOfWeek(parseISO(todayStr), { weekStartsOn: 1 })
  )

  useEffect(() => {
    setWeekStart(startOfWeek(currentMonth, { weekStartsOn: 1 }))
  }, [currentMonth])

  const weekDays = eachDayOfInterval({
    start: weekStart,
    end: endOfWeek(weekStart, { weekStartsOn: 1 }),
  })

  const apptByDate = useMemo(() => {
    const map: Record<string, AppointmentWithPatient[]> = {}
    for (const a of appointments) {
      if (!map[a.appointment_date]) map[a.appointment_date] = []
      map[a.appointment_date].push(a)
    }
    for (const key of Object.keys(map)) {
      map[key] = sortAppointmentsByDateTime(map[key])
    }
    return map
  }, [appointments])

  const prevWeek = () =>
    setWeekStart((d) => {
      const n = new Date(d)
      n.setDate(n.getDate() - 7)
      return n
    })
  const nextWeek = () =>
    setWeekStart((d) => {
      const n = new Date(d)
      n.setDate(n.getDate() + 7)
      return n
    })

  const weekLabel = `${format(weekStart, 'd MMM')} – ${format(
    endOfWeek(weekStart, { weekStartsOn: 1 }),
    'd MMM yyyy'
  )}`

  return (
    <div className="flex flex-col">
      {/* Week nav */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <button
          type="button"
          onClick={prevWeek}
          className="p-1.5 rounded-lg hover:bg-gray-200 text-[#64748B]"
          aria-label="Previous week"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs sm:text-sm font-semibold text-[#0F172A]">
          {weekLabel}
        </span>
        <button
          type="button"
          onClick={nextWeek}
          className="p-1.5 rounded-lg hover:bg-gray-200 text-[#64748B]"
          aria-label="Next week"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Desktop 7-column / Mobile stacked list */}
      <div className="hidden sm:grid sm:grid-cols-7 divide-x divide-[#E2E8F0] min-h-[340px]">
        {weekDays.map((day) => {
          const dateStr = format(day, 'yyyy-MM-dd')
          const dayAppts = apptByDate[dateStr] ?? []
          const isCurrentDay = dateStr === todayStr

          return (
            <div key={dateStr} className="flex flex-col min-w-0">
              <button
                type="button"
                onClick={() => onSelectDate(dateStr)}
                className={cn(
                  'py-2 text-center border-b border-[#E2E8F0] hover:bg-blue-50/50 transition-colors',
                  isCurrentDay && 'bg-[#EFF6FF]'
                )}
              >
                <div className="text-[11px] font-medium text-[#64748B]">
                  {format(day, 'EEE')}
                </div>
                <div
                  className={cn(
                    'w-7 h-7 mx-auto flex items-center justify-center rounded-full text-sm font-semibold mt-0.5',
                    isCurrentDay ? 'bg-[#2563EB] text-white' : 'text-[#0F172A]'
                  )}
                >
                  {format(day, 'd')}
                </div>
              </button>

              <div className="flex-1 p-1.5 space-y-1.5 overflow-y-auto">
                {dayAppts.length === 0 ? (
                  <p className="text-center text-xs text-gray-300 mt-4">—</p>
                ) : (
                  dayAppts.map((appt) => (
                    <button
                      key={appt.id}
                      type="button"
                      onClick={() =>
                        onSelectAppointment
                          ? onSelectAppointment(appt)
                          : onSelectDate(dateStr)
                      }
                      className={cn(
                        'w-full text-left rounded-lg px-2 py-1.5 text-xs border border-l-[3px] transition-opacity hover:opacity-85',
                        STATUS_CALENDAR_BOX[appt.status]
                      )}
                    >
                      <div className="font-semibold truncate">
                        {appt.patient.full_name}
                      </div>
                      <div className="opacity-85 truncate text-[11px]">
                        {appt.appointment_time
                          ? `${formatTimeShort(appt.appointment_time)} · `
                          : ''}
                        {ordinal(appt.followup_number)}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Mobile stacked week view (no horizontal overflow) */}
      <div className="sm:hidden divide-y divide-[#E2E8F0]">
        {weekDays.map((day) => {
          const dateStr = format(day, 'yyyy-MM-dd')
          const dayAppts = apptByDate[dateStr] ?? []
          const isCurrentDay = dateStr === todayStr

          return (
            <div key={dateStr} className="p-3">
              <div className="flex items-center justify-between mb-2">
                <button
                  type="button"
                  onClick={() => onSelectDate(dateStr)}
                  className="flex items-center gap-2"
                >
                  <span
                    className={cn(
                      'w-7 h-7 flex items-center justify-center rounded-full text-xs font-bold',
                      isCurrentDay
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-gray-100 text-[#0F172A]'
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                  <span className="text-sm font-semibold text-[#0F172A]">
                    {format(day, 'EEEE, d MMM')}
                  </span>
                </button>
                <span className="text-xs text-[#64748B]">
                  {dayAppts.length} visit{dayAppts.length === 1 ? '' : 's'}
                </span>
              </div>

              {dayAppts.length > 0 && (
                <div className="space-y-1.5 pl-9">
                  {dayAppts.map((appt) => (
                    <button
                      key={appt.id}
                      type="button"
                      onClick={() =>
                        onSelectAppointment
                          ? onSelectAppointment(appt)
                          : onSelectDate(dateStr)
                      }
                      className={cn(
                        'w-full text-left rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-2',
                        STATUS_COLORS[appt.status]
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold block truncate">
                            {appt.patient.full_name}
                          </span>
                          {appt.appointment_time && (
                            <span className="text-[11px] font-semibold shrink-0 opacity-90">
                              {formatTime(appt.appointment_time)}
                            </span>
                          )}
                        </div>
                        <span className="opacity-80">
                          Follow-up #{appt.followup_number} ·{' '}
                          {FOLLOWUP_TYPE_LABELS[appt.followup_type]}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
