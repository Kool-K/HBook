'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Phone,
  Calendar,
  Clock,
  Bell,
  CheckCircle2,
  PhoneCall,
  CalendarClock,
  XCircle,
  Loader2,
  History,
  Pencil,
  FileText,
} from 'lucide-react'
import { WhatsAppButton } from './whatsapp-dialog'
import {
  cn,
  formatDate,
  formatDateWithDay,
  formatTime,
  formatDateTime,
  normalizeTime,
  calcReminderDate,
  FOLLOWUP_TYPE_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
  ordinal,
} from '@/lib/utils'
import type {
  Appointment,
  AppointmentStatus,
  AppointmentWithPatient,
} from '@/lib/supabase/types'
import { toast } from '@/components/ui/use-toast'

interface AppointmentDetailSheetProps {
  appointment: AppointmentWithPatient | null
  open: boolean
  onClose: () => void
  onUpdate?: (updated: AppointmentWithPatient) => void
}

export function AppointmentDetailSheet({
  appointment,
  open,
  onClose,
  onUpdate,
}: AppointmentDetailSheetProps) {
  const [history, setHistory] = useState<Appointment[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [updatingAction, setUpdatingAction] = useState<string | null>(null)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [rescheduleDate, setRescheduleDate] = useState('')
  const [rescheduleTime, setRescheduleTime] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)

  const loadHistory = useCallback(async (id: string) => {
    setLoadingHistory(true)
    try {
      const res = await fetch(`/api/appointments/${id}`)
      if (res.ok) {
        const data = await res.json()
        setHistory(data.history ?? [])
      }
    } finally {
      setLoadingHistory(false)
    }
  }, [])

  useEffect(() => {
    if (open && appointment) {
      setRescheduleOpen(false)
      setConfirmCancel(false)
      setRescheduleDate(appointment.appointment_date)
      setRescheduleTime(appointment.appointment_time ?? '')
      loadHistory(appointment.id)
    }
  }, [open, appointment, loadHistory])

  if (!appointment) return null

  const previousAppointments = history.filter((h) => h.id !== appointment.id)
  const previousFollowup = history.find(
    (h) => h.followup_number === appointment.followup_number - 1
  )

  const handleStatusChange = async (newStatus: AppointmentStatus) => {
    setUpdatingAction(newStatus)
    try {
      const res = await fetch(`/api/appointments/${appointment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to update status')
      }
      const data = await res.json()
      onUpdate?.(data.appointment)
      toast({
        variant: 'success',
        title: `Marked as ${STATUS_LABELS[newStatus]}`,
        description: `${appointment.patient.full_name} — Follow-up #${appointment.followup_number}`,
      })
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Please try again',
      })
    } finally {
      setUpdatingAction(null)
    }
  }

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rescheduleDate) return
    setUpdatingAction('reschedule')
    try {
      const normalizedTime = rescheduleTime ? normalizeTime(rescheduleTime) : null
      const res = await fetch(`/api/appointments/${appointment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointment_date: rescheduleDate,
          appointment_time: normalizedTime,
          status: 'rescheduled',
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to reschedule')
      }
      const data = await res.json()
      onUpdate?.(data.appointment)
      setRescheduleOpen(false)
      toast({
        variant: 'success',
        title: 'Appointment rescheduled',
        description: `Moved to ${formatDateTime(rescheduleDate, normalizedTime)}. Reminder recalculated.`,
      })
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Reschedule failed',
        description: err instanceof Error ? err.message : 'Please try again',
      })
    } finally {
      setUpdatingAction(null)
    }
  }

  const handleCancel = async () => {
    setUpdatingAction('cancel')
    try {
      const res = await fetch(`/api/appointments/${appointment.id}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to cancel')
      }
      const data = await res.json()
      onUpdate?.(data.appointment)
      setConfirmCancel(false)
      toast({
        title: 'Appointment cancelled',
        description: 'Follow-up history has been preserved.',
      })
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Cancellation failed',
        description: err instanceof Error ? err.message : 'Please try again',
      })
    } finally {
      setUpdatingAction(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader className="text-left">
          <div className="flex items-start justify-between gap-2.5 pr-7">
            <div className="min-w-0 flex-1 text-left">
              <DialogTitle className="text-lg font-bold text-[#0F172A] text-left leading-snug break-words">
                {appointment.patient?.full_name}
              </DialogTitle>
              <DialogDescription className="mt-1 text-left text-xs sm:text-sm leading-relaxed">
                <span className="font-semibold text-[#2563EB]">
                  Follow-up {appointment.followup_number} (
                  {ordinal(appointment.followup_number)})
                </span>
                <span className="mx-1.5 text-gray-300">·</span>
                <span className="text-[#64748B]">
                  {FOLLOWUP_TYPE_LABELS[appointment.followup_type]}
                </span>
              </DialogDescription>
            </div>
            <span
              className={cn(
                'px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 mt-0.5',
                STATUS_COLORS[appointment.status]
              )}
            >
              {STATUS_LABELS[appointment.status]}
            </span>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {/* Core details card */}
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-3 text-sm">
            {appointment.patient?.phone && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B] flex items-center gap-2">
                  <Phone className="w-4 h-4" />
                  Phone
                </span>
                <a
                  href={`tel:${appointment.patient.phone}`}
                  className="font-medium text-[#2563EB] hover:underline"
                >
                  {appointment.patient.phone}
                </a>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B] flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                Appointment Date
              </span>
              <span className="font-semibold text-[#0F172A]">
                {formatDateWithDay(appointment.appointment_date)}
              </span>
            </div>

            {appointment.appointment_time && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B] flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Time Slot
                </span>
                <span className="font-semibold text-[#2563EB] bg-[#EFF6FF] px-2.5 py-0.5 rounded-full text-xs">
                  {formatTime(appointment.appointment_time)} (IST)
                </span>
              </div>
            )}

            {previousFollowup && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#64748B] flex items-center gap-2">
                  <History className="w-4 h-4" />
                  Previous Appointment
                </span>
                <span className="font-medium text-[#0F172A]">
                  {formatDate(previousFollowup.appointment_date)} (#
                  {previousFollowup.followup_number})
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B] flex items-center gap-2">
                <Bell className="w-4 h-4" />
                Reminder Date
              </span>
              <span className="font-medium text-[#0F172A]">
                {formatDate(
                  appointment.reminder_date ||
                    calcReminderDate(
                      appointment.appointment_date,
                      appointment.reminder_days
                    )
                )}{' '}
                <span className="text-xs text-[#64748B]">
                  ({appointment.reminder_days}d before)
                </span>
              </span>
            </div>

            {appointment.notes && (
              <div className="pt-2 border-t border-[#E2E8F0]">
                <span className="text-xs font-medium text-[#64748B] flex items-center gap-1.5 mb-1">
                  <FileText className="w-3.5 h-3.5" />
                  Notes
                </span>
                <p className="text-sm text-[#0F172A] whitespace-pre-wrap">
                  {appointment.notes}
                </p>
              </div>
            )}
          </div>

          {/* Quick Actions */}
          {appointment.status !== 'cancelled' && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wide">
                Quick Actions
              </p>

              <div className="grid grid-cols-2 gap-2">
                {(appointment.status === 'scheduled' ||
                  appointment.status === 'rescheduled' ||
                  appointment.status === 'contacted') && (
                  <WhatsAppButton
                    appointment={appointment}
                    className="col-span-2"
                  />
                )}

                {appointment.status !== 'contacted' &&
                  appointment.status !== 'completed' && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!!updatingAction}
                      onClick={() => handleStatusChange('contacted')}
                      className="border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100 h-11"
                    >
                      {updatingAction === 'contacted' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <PhoneCall className="w-4 h-4" />
                      )}
                      Mark Contacted
                    </Button>
                  )}

                {appointment.status !== 'completed' && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!!updatingAction}
                    onClick={() => handleStatusChange('completed')}
                    className="border-green-200 bg-green-50/70 text-green-800 hover:bg-green-100 h-11"
                  >
                    {updatingAction === 'completed' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Mark Completed
                  </Button>
                )}

                <Button
                  type="button"
                  variant="outline"
                  disabled={!!updatingAction}
                  onClick={() => {
                    setRescheduleOpen((v) => !v)
                    setConfirmCancel(false)
                  }}
                  className="border-blue-200 bg-blue-50/60 text-blue-800 hover:bg-blue-100 h-11"
                >
                  <CalendarClock className="w-4 h-4" />
                  Reschedule
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  asChild
                  className="h-11"
                >
                  <Link href={`/scheduler?edit=${appointment.id}`} onClick={onClose}>
                    <Pencil className="w-4 h-4" />
                    Edit Details
                  </Link>
                </Button>
              </div>

              {/* Inline Reschedule Picker */}
              {rescheduleOpen && (
                <form
                  onSubmit={handleReschedule}
                  className="rounded-xl border border-blue-200 bg-[#EFF6FF] p-3 space-y-2.5"
                >
                  <label className="block text-xs font-semibold text-[#1E3A8A]">
                    Select new appointment date &amp; time
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      required
                      className="bg-white flex-1 min-w-[130px]"
                    />
                    <Input
                      type="time"
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value)}
                      className="bg-white w-32"
                      aria-label="New appointment time"
                    />
                    <Button
                      type="submit"
                      disabled={updatingAction === 'reschedule'}
                      className="bg-[#2563EB] hover:bg-[#1E3A8A] shrink-0"
                    >
                      {updatingAction === 'reschedule' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        'Save'
                      )}
                    </Button>
                  </div>
                  <p className="text-xs text-[#1E3A8A]/80">
                    Updates this follow-up (#{appointment.followup_number}) in place and
                    recalculates reminder to{' '}
                    <strong>
                      {formatDate(
                        calcReminderDate(rescheduleDate, appointment.reminder_days)
                      )}
                    </strong>
                    .
                  </p>
                </form>
              )}

              {/* Cancel section */}
              {!confirmCancel ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmCancel(true)
                    setRescheduleOpen(false)
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-red-600 hover:text-red-700 font-medium pt-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel appointment
                </button>
              ) : (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-center justify-between gap-2">
                  <span className="text-xs text-red-800 font-medium">
                    Cancel this appointment? History is kept.
                  </span>
                  <div className="flex gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirmCancel(false)}
                      className="h-8 text-xs"
                    >
                      Keep
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={updatingAction === 'cancel'}
                      onClick={handleCancel}
                      className="h-8 text-xs"
                    >
                      {updatingAction === 'cancel' ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        'Confirm'
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Previous follow-up history */}
          <div className="pt-2 border-t border-[#E2E8F0]">
            <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wide mb-2">
              Patient Follow-up History
            </p>
            {loadingHistory ? (
              <div className="text-xs text-[#64748B] flex items-center gap-1.5 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading history…
              </div>
            ) : previousAppointments.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                This is the first recorded follow-up for this patient.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {previousAppointments.map((prev) => (
                  <div
                    key={prev.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#0F172A]">
                        Follow-up {prev.followup_number}
                      </span>
                      <span className="text-[#64748B] ml-2">
                        {formatDateTime(prev.appointment_date, prev.appointment_time)} ·{' '}
                        {FOLLOWUP_TYPE_LABELS[prev.followup_type]}
                      </span>
                    </div>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0',
                        STATUS_COLORS[prev.status]
                      )}
                    >
                      {STATUS_LABELS[prev.status]}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
