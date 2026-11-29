'use client'

import { useMemo } from 'react'
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
} from 'date-fns'
import {
  cn,
  STATUS_CALENDAR_BOX,
  formatTimeShort,
  sortAppointmentsByDateTime,
  todayIST,
} from '@/lib/utils'
import type { AppointmentWithPatient, AppointmentStatus } from '@/lib/supabase/types'

interface Props {
  year: number
  month: number
  appointments: AppointmentWithPatient[]
  selectedDate: string | null
  onSelectDate: (date: string) => void
  onSelectAppointment?: (appt: AppointmentWithPatient) => void
}

const DAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MAX_VISIBLE_BOXES = 3

export default function CalendarMonth({
  year,
  month,
  appointments,
  selectedDate,
  onSelectDate,
  onSelectAppointment,
}: Props) {
  const monthStart = startOfMonth(new Date(year, month, 1))
  const monthEnd = endOfMonth(monthStart)
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 })
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 })
  const days = eachDayOfInterval({ start: calStart, end: calEnd })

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

  const todayStr = todayIST()

  return (
    <div className="select-none">
      {/* Day-of-week header */}
      <div className="grid grid-cols-7 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        {DAY_HEADERS.map((d) => (
          <div
            key={d}
            className="py-2.5 text-center text-xs font-semibold text-[#64748B]"
          >
            <span className="hidden sm:inline">{d}</span>
            <span className="sm:hidden">{d[0]}</span>
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7">
        {days.map((day, idx) => {
          const dateStr = format(day, 'yyyy-MM-dd')
          const dayAppts = apptByDate[dateStr] ?? []
          const isCurrentMonth = isSameMonth(day, monthStart)
          const isSelected = selectedDate === dateStr
          const isCurrentDay = dateStr === todayStr

          const visibleDesktop = dayAppts.slice(0, MAX_VISIBLE_BOXES)
          const extraDesktop = dayAppts.length - MAX_VISIBLE_BOXES
          const extraMobile = dayAppts.length - 2

          return (
            <div
              key={dateStr}
              role="button"
              tabIndex={0}
              onClick={() => onSelectDate(dateStr)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectDate(dateStr)
                }
              }}
              className={cn(
                'relative flex flex-col items-stretch p-1 sm:p-1.5 min-h-[78px] sm:min-h-[112px] cursor-pointer min-w-0',
                'border-b border-r border-[#E2E8F0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]',
                idx % 7 === 6 && 'border-r-0',
                !isCurrentMonth && 'bg-gray-50/70',
                isSelected && 'bg-[#EFF6FF]',
                'hover:bg-blue-50/50 transition-colors'
              )}
              aria-label={`${format(day, 'd MMMM yyyy')}${
                dayAppts.length
                  ? `, ${dayAppts.length} appointment${dayAppts.length > 1 ? 's' : ''}`
                  : ''
              }`}
              aria-pressed={isSelected}
            >
              {/* Date header row */}
              <div className="flex items-center justify-between gap-1 mb-1">
                <span
                  className={cn(
                    'flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full text-xs font-medium shrink-0',
                    !isCurrentMonth && 'text-gray-300',
                    isCurrentMonth && !isCurrentDay && !isSelected && 'text-[#0F172A]',
                    isCurrentDay && 'bg-[#2563EB] text-white font-semibold',
                    isSelected && !isCurrentDay && 'ring-2 ring-[#2563EB] text-[#1E3A8A] font-semibold'
                  )}
                >
                  {format(day, 'd')}
                </span>
                {dayAppts.length > 0 && (
                  <span className="hidden sm:inline-block text-[10px] font-semibold text-[#64748B] px-1">
                    {dayAppts.length}
                  </span>
                )}
              </div>

              {/* Color-coded appointment boxes */}
              {dayAppts.length > 0 && (
                <div className="flex flex-col gap-1 min-w-0">
                  {visibleDesktop.map((a, pillIdx) => {
                    const shortTime = formatTimeShort(a.appointment_time)
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (onSelectAppointment) {
                            onSelectAppointment(a)
                          } else {
                            onSelectDate(dateStr)
                          }
                        }}
                        title={`${a.patient?.full_name}${shortTime ? ` (${shortTime})` : ''}`}
                        className={cn(
                          'w-full text-left rounded-md border border-l-[3px] px-1 sm:px-1.5 py-0.5 text-[10px] sm:text-[11px] leading-tight transition-opacity hover:opacity-85 truncate',
                          pillIdx >= 2 && 'hidden sm:block',
                          STATUS_CALENDAR_BOX[a.status as AppointmentStatus]
                        )}
                      >
                        {shortTime && (
                          <span className="font-bold mr-1 opacity-90">
                            {shortTime}
                          </span>
                        )}
                        <span className="font-medium">
                          {a.patient?.full_name}
                        </span>
                      </button>
                    )
                  })}

                  {/* Overflow indicators (responsive mobile vs desktop) */}
                  {extraMobile > 0 && (
                    <span className="sm:hidden text-[9px] font-semibold text-[#2563EB] px-1 leading-none">
                      +{extraMobile} more
                    </span>
                  )}
                  {extraDesktop > 0 && (
                    <span className="hidden sm:block text-[10px] font-semibold text-[#2563EB] px-1 leading-none">
                      +{extraDesktop} more
                    </span>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
