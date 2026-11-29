'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { X, PlusCircle, Loader2, ChevronRight, Clock } from 'lucide-react'
import { WhatsAppButton } from '@/components/scheduler/whatsapp-dialog'
import {
  cn,
  STATUS_COLORS,
  STATUS_DOT,
  STATUS_LABELS,
  FOLLOWUP_TYPE_LABELS,
  formatTime,
  sortAppointmentsByDateTime,
  ordinal,
} from '@/lib/utils'
import type { AppointmentWithPatient, AppointmentStatus } from '@/lib/supabase/types'
import { format, parseISO } from 'date-fns'
import { toast } from '@/components/ui/use-toast'

interface Props {
  date: string
  appointments: AppointmentWithPatient[]
  onClose: () => void
  onStatusChange?: () => void
  onSelectAppointment?: (appt: AppointmentWithPatient) => void
}

const QUICK_STATUSES: { status: AppointmentStatus; label: string }[] = [
  { status: 'contacted', label: 'Contacted' },
  { status: 'completed', label: 'Completed' },
]

export default function DayAppointmentsList({
  date,
  appointments,
  onClose,
  onStatusChange,
  onSelectAppointment,
}: Props) {
  const [updating, setUpdating] = useState<string | null>(null)
  const [localAppts, setLocalAppts] = useState(() =>
    sortAppointmentsByDateTime(appointments)
  )

  useEffect(() => {
    setLocalAppts(sortAppointmentsByDateTime(appointments))
  }, [appointments])

  const handleStatusUpdate = async (apptId: string, status: AppointmentStatus) => {
    setUpdating(apptId + status)
    try {
      const res = await fetch(`/api/appointments/${apptId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      if (res.ok) {
        const data = await res.json()
        const updated = data.appointment as AppointmentWithPatient
        setLocalAppts((prev) =>
          prev.map((a) => (a.id === apptId ? updated : a))
        )
        toast({
          variant: 'success',
          title: `Marked as ${STATUS_LABELS[status]}`,
        })
        onStatusChange?.()
      }
    } catch (err) {
      console.error('Status update failed', err)
    } finally {
      setUpdating(null)
    }
  }

  const displayDate = (() => {
    try {
      return format(parseISO(date), 'EEEE, d MMMM yyyy')
    } catch {
      return date
    }
  })()

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#E2E8F0]">
        <div>
          <h3 className="font-semibold text-[#0F172A] text-sm">{displayDate}</h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            {localAppts.length === 0
              ? 'No appointments'
              : `${localAppts.length} appointment${localAppts.length > 1 ? 's' : ''}`}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-gray-100 text-[#64748B]"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Appointment list */}
      <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
        {localAppts.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-[#64748B]">
            <p className="text-sm">No appointments for this day</p>
          </div>
        ) : (
          localAppts.map((appt) => (
            <div key={appt.id} className="p-4 hover:bg-gray-50/60 transition-colors">
              <button
                type="button"
                onClick={() => onSelectAppointment?.(appt)}
                className="w-full text-left flex items-start justify-between gap-2 group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full shrink-0',
                        STATUS_DOT[appt.status]
                      )}
                    />
                    <span className="font-semibold text-[#0F172A] group-hover:text-[#2563EB] text-sm truncate">
                      {appt.patient.full_name}
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] mt-1 ml-4 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span>
                        Follow-up {appt.followup_number} ({ordinal(appt.followup_number)})
                      </span>
                      {appt.appointment_time && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded-full">
                          <Clock className="w-3 h-3" />
                          {formatTime(appt.appointment_time)}
                        </span>
                      )}
                    </div>
                    <div className="truncate">
                      {FOLLOWUP_TYPE_LABELS[appt.followup_type]}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={cn(
                      'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                      STATUS_COLORS[appt.status]
                    )}
                  >
                    {STATUS_LABELS[appt.status]}
                  </span>
                  <ChevronRight className="w-4 h-4 text-gray-300" />
                </div>
              </button>

              {appt.patient.phone && (
                <div className="ml-4 mt-1 text-xs">
                  <a
                    href={`tel:${appt.patient.phone}`}
                    className="text-[#2563EB] hover:underline"
                  >
                    {appt.patient.phone}
                  </a>
                </div>
              )}

              {/* Quick actions */}
              {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                <div className="flex flex-wrap gap-1.5 mt-3 ml-4">
                  <WhatsAppButton
                    appointment={appt}
                    variant="chip"
                  />
                  {QUICK_STATUSES.filter((q) => q.status !== appt.status).map(
                    ({ status, label }) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => handleStatusUpdate(appt.id, status)}
                        disabled={!!updating}
                        className={cn(
                          'flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors',
                          'disabled:opacity-50 disabled:cursor-not-allowed',
                          status === 'completed'
                            ? 'border-green-200 bg-green-50 text-green-700 hover:bg-green-100'
                            : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                        )}
                      >
                        {updating === appt.id + status && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        {label}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectAppointment?.(appt)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                  >
                    Reschedule / Details
                  </button>
                </div>
              )}

              {appt.notes && (
                <p className="mt-2 ml-4 text-xs text-[#64748B] italic line-clamp-2">
                  {appt.notes}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Add appointment CTA */}
      <div className="p-4 border-t border-[#E2E8F0]">
        <Link
          href={`/scheduler?date=${date}`}
          className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1E3A8A] text-white text-sm font-semibold transition-colors"
        >
          <PlusCircle className="w-4 h-4" />
          Add follow-up on this date
        </Link>
      </div>
    </div>
  )
}
