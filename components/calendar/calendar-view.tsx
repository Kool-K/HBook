'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  parseISO,
} from 'date-fns'
import {
  CalendarDays,
  List,
  AlignJustify,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { cn, todayIST } from '@/lib/utils'
import type { AppointmentWithPatient } from '@/lib/supabase/types'
import CalendarMonth from './calendar-month'
import CalendarWeek from './calendar-week'
import CalendarAgenda from './calendar-agenda'
import DayAppointmentsList from './day-appointments-list'
import { AppointmentDetailSheet } from '@/components/scheduler/appointment-detail-sheet'

type ViewMode = 'month' | 'week' | 'agenda'

export default function CalendarView() {
  const todayStr = todayIST()
  const todayDate = parseISO(todayStr)

  const [currentMonth, setCurrentMonth] = useState(
    new Date(todayDate.getFullYear(), todayDate.getMonth(), 1)
  )
  const [viewMode, setViewMode] = useState<ViewMode>('month')
  const [selectedDate, setSelectedDate] = useState<string | null>(todayStr)
  const [appointments, setAppointments] = useState<AppointmentWithPatient[]>([])
  const [loading, setLoading] = useState(false)
  const [activeAppointment, setActiveAppointment] =
    useState<AppointmentWithPatient | null>(null)

  const fetchAppointments = useCallback(async (monthStart: Date) => {
    setLoading(true)
    try {
      const from = format(
        startOfWeek(startOfMonth(monthStart), { weekStartsOn: 1 }),
        'yyyy-MM-dd'
      )
      const to = format(
        endOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 }),
        'yyyy-MM-dd'
      )
      const res = await fetch(`/api/appointments?from=${from}&to=${to}`, {
        cache: 'no-store',
      })
      if (!res.ok) throw new Error('Failed to fetch')
      const data: AppointmentWithPatient[] = await res.json()
      setAppointments(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error('Calendar fetch error:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAppointments(currentMonth)
  }, [currentMonth, fetchAppointments])

  const prevMonth = () =>
    setCurrentMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
  const nextMonth = () =>
    setCurrentMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
  const goToToday = () => {
    const now = parseISO(todayIST())
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1))
    setSelectedDate(todayIST())
  }

  const selectedAppts = selectedDate
    ? appointments.filter((a) => a.appointment_date === selectedDate)
    : []

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      {/* Main Calendar Container */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div
          className={cn(
            'bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden',
            selectedDate && viewMode === 'month' ? 'lg:col-span-8' : 'lg:col-span-12'
          )}
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={prevMonth}
                className="p-2 rounded-xl hover:bg-gray-100 text-[#64748B]"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A] min-w-[125px] text-center">
                {format(currentMonth, 'MMMM yyyy')}
              </h2>
              <button
                type="button"
                onClick={nextMonth}
                className="p-2 rounded-xl hover:bg-gray-100 text-[#64748B]"
                aria-label="Next month"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goToToday}
                className="ml-1 px-2.5 py-1 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF]"
              >
                Today
              </button>
            </div>

            {/* View toggle */}
            <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-0.5">
              {[
                { mode: 'month' as ViewMode, icon: CalendarDays, label: 'Month' },
                { mode: 'week' as ViewMode, icon: AlignJustify, label: 'Week' },
                { mode: 'agenda' as ViewMode, icon: List, label: 'Agenda' },
              ].map(({ mode, icon: Icon, label }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors',
                    viewMode === mode
                      ? 'bg-white text-[#2563EB] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  )}
                  aria-label={label}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Loading bar */}
          {loading && (
            <div className="h-0.5 bg-blue-100 overflow-hidden">
              <div className="h-full w-1/3 bg-[#2563EB] animate-pulse" />
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 px-4 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-500" /> Scheduled
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Contacted
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-green-500" /> Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-purple-500" /> Rescheduled
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500" /> Cancelled
            </span>
          </div>

          {/* Active View */}
          {viewMode === 'month' && (
            <CalendarMonth
              year={currentMonth.getFullYear()}
              month={currentMonth.getMonth()}
              appointments={appointments}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              onSelectAppointment={(appt) => setActiveAppointment(appt)}
            />
          )}
          {viewMode === 'week' && (
            <CalendarWeek
              currentMonth={currentMonth}
              appointments={appointments}
              onSelectDate={(date) => {
                setSelectedDate(date)
                setViewMode('month')
              }}
              onSelectAppointment={(appt) => setActiveAppointment(appt)}
            />
          )}
          {viewMode === 'agenda' && (
            <CalendarAgenda
              appointments={appointments}
              onSelectAppointment={(appt) => setActiveAppointment(appt)}
            />
          )}
        </div>

        {/* Desktop side panel for selected date */}
        {selectedDate && viewMode === 'month' && (
          <div className="hidden lg:block lg:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden min-h-[420px]">
            <DayAppointmentsList
              date={selectedDate}
              appointments={selectedAppts}
              onClose={() => setSelectedDate(null)}
              onStatusChange={() => fetchAppointments(currentMonth)}
              onSelectAppointment={(appt) => setActiveAppointment(appt)}
            />
          </div>
        )}
      </div>

      {/* Mobile & Tablet bottom sheet for selected date */}
      {selectedDate && viewMode === 'month' && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div
            className="absolute inset-0 bg-black/30"
            onClick={() => setSelectedDate(null)}
          />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl max-h-[75vh] overflow-y-auto shadow-2xl safe-pb">
            <div className="flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-gray-300" />
            </div>
            <DayAppointmentsList
              date={selectedDate}
              appointments={selectedAppts}
              onClose={() => setSelectedDate(null)}
              onStatusChange={() => fetchAppointments(currentMonth)}
              onSelectAppointment={(appt) => setActiveAppointment(appt)}
            />
          </div>
        </div>
      )}

      {/* Full Appointment Details Modal */}
      <AppointmentDetailSheet
        appointment={activeAppointment}
        open={Boolean(activeAppointment)}
        onClose={() => setActiveAppointment(null)}
        onUpdate={(updated) => {
          setActiveAppointment(updated)
          fetchAppointments(currentMonth)
        }}
      />
    </div>
  )
}
