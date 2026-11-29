'use client'

import { useState, useEffect, useCallback } from 'react'
import { RefreshCw, Calendar, ChevronRight, Plus } from 'lucide-react'
import { cn, formatDate, formatTime, STATUS_COLORS, STATUS_LABELS, STATUS_DOT, ordinal } from '@/lib/utils'
import type { AppointmentWithPatient } from '@/lib/supabase/types'
import { AppointmentDetailSheet } from './appointment-detail-sheet'

interface RecentAppointmentsProps {
  refreshSignal?: number
  onNewAppointment?: () => void
}

export function RecentAppointments({ refreshSignal, onNewAppointment }: RecentAppointmentsProps) {
  const [appointments, setAppointments] = useState<AppointmentWithPatient[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<AppointmentWithPatient | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const fetchAppointments = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/appointments?limit=20')
      if (res.ok) {
        const json = await res.json()
        setAppointments(json.appointments ?? [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAppointments()
  }, [fetchAppointments, refreshSignal])

  const handleRowClick = (appt: AppointmentWithPatient) => {
    setSelected(appt)
    setSheetOpen(true)
  }

  const handleSheetClose = () => {
    setSheetOpen(false)
    // Refresh after any action in the sheet
    fetchAppointments()
  }

  // Short type label for table
  const typeShort: Record<string, string> = {
    general: 'General',
    medicine: 'Medicine',
    local_application: 'Local App.',
    crushed_tablets: 'Crushed Tab.',
    other: 'Other',
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <h2 className="font-semibold text-gray-900">Recent Appointments</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchAppointments}
            disabled={loading}
            className="p-1.5 rounded-md hover:bg-gray-100 transition-colors text-gray-500 disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
          <button
            onClick={onNewAppointment}
            className="flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 px-2 py-1.5 rounded-md hover:bg-blue-50 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {loading && appointments.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-gray-400 text-sm">
            <RefreshCw className="w-4 h-4 animate-spin mr-2" />
            Loading…
          </div>
        ) : appointments.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-gray-400 gap-2">
            <Calendar className="w-8 h-8 opacity-40" />
            <span className="text-sm">No appointments yet</span>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden md:table w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 uppercase tracking-wide">Patient</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 uppercase tracking-wide">#</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 uppercase tracking-wide">Type</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 uppercase tracking-wide">Date</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 uppercase tracking-wide">Status</th>
                  <th className="w-6" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {appointments.map(appt => (
                  <tr
                    key={appt.id}
                    onClick={() => handleRowClick(appt)}
                    className="hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-medium text-gray-900 max-w-[140px] truncate">
                      {appt.patient?.full_name ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{ordinal(appt.followup_number)}</td>
                    <td className="px-4 py-3 text-gray-500 max-w-[100px] truncate">
                      {typeShort[appt.followup_type] ?? appt.followup_type}
                    </td>
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                      <div>{formatDate(appt.appointment_date)}</div>
                      {appt.appointment_time && (
                        <div className="text-xs font-medium text-[#2563EB]">
                          {formatTime(appt.appointment_time)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium', STATUS_COLORS[appt.status])}>
                        <span className={cn('w-1.5 h-1.5 rounded-full', STATUS_DOT[appt.status])} />
                        {STATUS_LABELS[appt.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      <ChevronRight className="w-4 h-4" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobile list */}
            <ul className="md:hidden divide-y divide-gray-100">
              {appointments.map(appt => (
                <li key={appt.id}>
                  <button
                    onClick={() => handleRowClick(appt)}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 transition-colors"
                  >
                    <div className={cn('w-2 h-2 rounded-full shrink-0', STATUS_DOT[appt.status])} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-gray-900 text-sm truncate">{appt.patient?.full_name}</span>
                        <span className="text-xs text-gray-500 shrink-0">
                          {formatDate(appt.appointment_date)}
                          {appt.appointment_time ? ` · ${formatTime(appt.appointment_time)}` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs text-gray-500">{ordinal(appt.followup_number)} follow-up</span>
                        <span className="text-gray-300">·</span>
                        <span className="text-xs text-gray-500">{typeShort[appt.followup_type]}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {selected && (
        <AppointmentDetailSheet
          appointment={selected}
          open={sheetOpen}
          onClose={handleSheetClose}
          onUpdate={(updated) => {
            setAppointments(prev => prev.map(a => a.id === updated.id ? updated : a))
            setSelected(updated)
          }}
        />
      )}
    </div>
  )
}
