'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Calendar,
  CalendarClock,
  Clock,
  BellRing,
  AlertTriangle,
  PhoneCall,
  CheckCircle2,
  User,
  CalendarPlus,
  Phone,
  Loader2,
  ChevronRight,
  BookUser,
  Mail,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  cn,
  formatDate,
  formatTime,
  formatDateTime,
  normalizeTime,
  calcReminderDate,
  FOLLOWUP_TYPE_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
  ordinal,
} from '@/lib/utils'
import type { AppointmentWithPatient } from '@/lib/supabase/types'
import { PatientDetailModal } from '@/components/scheduler/patient-detail-modal'
import { AppointmentDetailSheet } from '@/components/scheduler/appointment-detail-sheet'
import { WhatsAppButton } from '@/components/scheduler/whatsapp-dialog'
import { ContactImportDialog } from '@/components/scheduler/contact-import-dialog'
import { PushSubscriptionManager } from '@/components/reminders/push-subscription-manager'
import { toast } from '@/components/ui/use-toast'

interface DashboardContentProps {
  todayAppointments: AppointmentWithPatient[]
  upcomingAppointments: AppointmentWithPatient[]
  patientsToContact: AppointmentWithPatient[]
  overdueAppointments: AppointmentWithPatient[]
  doctorName?: string | null
}

export function DashboardContent({
  todayAppointments,
  upcomingAppointments,
  patientsToContact,
  overdueAppointments,
  doctorName,
}: DashboardContentProps) {
  const router = useRouter()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)
  const [selectedAppointment, setSelectedAppointment] =
    useState<AppointmentWithPatient | null>(null)
  const [rescheduleTarget, setRescheduleTarget] =
    useState<AppointmentWithPatient | null>(null)
  const [newDate, setNewDate] = useState('')
  const [newTime, setNewTime] = useState('')
  const [activeStatKey, setActiveStatKey] = useState<
    'today' | 'upcoming' | 'contact' | 'overdue' | null
  >(null)
  const [importContactsOpen, setImportContactsOpen] = useState(false)
  const [sendingScheduleEmail, setSendingScheduleEmail] = useState(false)

  const handleMarkContacted = async (appt: AppointmentWithPatient) => {
    setBusyId(appt.id)
    try {
      const res = await fetch(`/api/appointments/${appt.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'contacted' }),
      })
      if (!res.ok) throw new Error('Failed to update status')
      toast({
        variant: 'success',
        title: 'Marked as contacted',
        description: `${appt.patient?.full_name} — Follow-up #${appt.followup_number}`,
      })
      router.refresh()
    } catch {
      toast({
        variant: 'destructive',
        title: 'Could not update',
        description: 'Please try again.',
      })
    } finally {
      setBusyId(null)
    }
  }

  const handleEmailMySchedule = async () => {
    setSendingScheduleEmail(true)
    try {
      const res = await fetch('/api/reminders/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'schedule' }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Could not send schedule email')
      }

      window.dispatchEvent(new CustomEvent('hbook:notifications-updated'))

      if (data.appointmentCount === 0) {
        toast({
          title: 'No appointments today',
          description: 'Add an appointment for today to email your daily schedule.',
        })
        return
      }

      if (!data.emailConfigured) {
        toast({
          variant: 'destructive',
          title: 'Email sender not configured',
          description: 'Please check SMTP_USER / SMTP_PASS or RESEND_API_KEY in Vercel.',
        })
        return
      }

      if (data.emailsSent > 0) {
        toast({
          variant: 'success',
          title: "Today's schedule emailed",
          description: data.recipientEmail
            ? `Sent ${data.appointmentCount} appointment(s) to ${data.recipientEmail}.`
            : `Sent ${data.appointmentCount} appointment(s) to your registered email.`,
        })
      } else {
        toast({
          variant: 'destructive',
          title: 'Email delivery failed',
          description: data.emailError || 'Check your SMTP settings and try again.',
        })
      }
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to send schedule',
        description: err instanceof Error ? err.message : 'Please try again.',
      })
    } finally {
      setSendingScheduleEmail(false)
    }
  }

  const openReschedule = (appt: AppointmentWithPatient) => {
    setRescheduleTarget(appt)
    setNewDate(appt.appointment_date)
    setNewTime(appt.appointment_time ?? '')
  }

  const submitReschedule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rescheduleTarget || !newDate) return
    setBusyId(rescheduleTarget.id)
    try {
      const normalizedTime = newTime ? normalizeTime(newTime) : null
      const res = await fetch(`/api/appointments/${rescheduleTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointment_date: newDate,
          appointment_time: normalizedTime,
          status: 'rescheduled',
        }),
      })
      if (!res.ok) throw new Error('Failed to reschedule')
      toast({
        variant: 'success',
        title: 'Appointment rescheduled',
        description: `${rescheduleTarget.patient?.full_name} moved to ${formatDateTime(newDate, normalizedTime)}`,
      })
      setRescheduleTarget(null)
      router.refresh()
    } catch {
      toast({
        variant: 'destructive',
        title: 'Reschedule failed',
        description: 'Please try again.',
      })
    } finally {
      setBusyId(null)
    }
  }

  const stats = [
    {
      key: 'today' as const,
      label: 'Today',
      title: "Today's Appointments",
      description: 'Scheduled patient visits for today',
      items: todayAppointments,
      count: todayAppointments.length,
      icon: Calendar,
      style: 'bg-blue-50 text-[#2563EB] border-blue-200 hover:border-blue-400',
      textColor: 'text-[#1E3A8A]',
    },
    {
      key: 'upcoming' as const,
      label: 'Upcoming (7d)',
      title: 'Upcoming Appointments (Next 7 Days)',
      description: 'Scheduled visits over the coming week',
      items: upcomingAppointments,
      count: upcomingAppointments.length,
      icon: Clock,
      style: 'bg-white text-[#2563EB] border-[#E2E8F0] hover:border-blue-300',
      textColor: 'text-[#0F172A]',
    },
    {
      key: 'contact' as const,
      label: 'To Contact',
      title: 'Patients to Contact',
      description: 'Reminder date has arrived and waiting for outreach',
      items: patientsToContact,
      count: patientsToContact.length,
      icon: BellRing,
      style:
        patientsToContact.length > 0
          ? 'bg-amber-50 text-amber-700 border-amber-200 hover:border-amber-400'
          : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-blue-300',
      textColor:
        patientsToContact.length > 0 ? 'text-amber-800' : 'text-[#0F172A]',
    },
    {
      key: 'overdue' as const,
      label: 'Overdue',
      title: 'Overdue Follow-ups',
      description: 'Past follow-up date without completion',
      items: overdueAppointments,
      count: overdueAppointments.length,
      icon: AlertTriangle,
      style:
        overdueAppointments.length > 0
          ? 'bg-red-50 text-red-700 border-red-200 hover:border-red-400'
          : 'bg-white text-[#64748B] border-[#E2E8F0] hover:border-blue-300',
      textColor:
        overdueAppointments.length > 0 ? 'text-red-700' : 'text-[#0F172A]',
    },
  ]

  const activeStat = stats.find((s) => s.key === activeStatKey) ?? null

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header + Quick Add */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
            {doctorName ? `Welcome, ${doctorName}` : 'Clinic Overview'}
          </h2>
          <p className="text-sm text-[#64748B] mt-0.5">
            Daily follow-ups and patients due for a reminder call
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            disabled={sendingScheduleEmail}
            onClick={handleEmailMySchedule}
            className="h-11 px-4 rounded-xl border-[#E2E8F0] bg-white hover:bg-gray-50"
          >
            {sendingScheduleEmail ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
            ) : (
              <Mail className="w-4 h-4 text-[#2563EB]" />
            )}
            Email My Schedule
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setImportContactsOpen(true)}
            className="h-11 px-4 rounded-xl border-[#E2E8F0] bg-white hover:bg-gray-50"
          >
            <BookUser className="w-4 h-4 text-[#2563EB]" />
            Import Contacts
          </Button>
          <Button
            asChild
            className="bg-[#2563EB] hover:bg-[#1E3A8A] text-white h-11 px-5 rounded-xl shrink-0"
          >
            <Link href="/scheduler">
              <CalendarPlus className="w-4 h-4" />
              New Follow-up
            </Link>
          </Button>
        </div>
      </div>

      {/* Tappable Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveStatKey(item.key)}
              className={cn(
                'group rounded-2xl border p-4 shadow-sm transition-all text-left w-full cursor-pointer',
                'hover:shadow-md active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]',
                item.style
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide opacity-80">
                  {item.label}
                </span>
                <Icon className="w-4 h-4 opacity-80" />
              </div>
              <div className="flex items-end justify-between mt-2">
                <p className={cn('text-2xl sm:text-3xl font-bold leading-none', item.textColor)}>
                  {item.count}
                </p>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium opacity-70 group-hover:opacity-100">
                  Details
                  <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Push Notification Opt-in Banner (only shown if not yet subscribed) */}
      <PushSubscriptionManager compact />

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Priority: Patients to Contact */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div
            className={cn(
              'px-5 py-4 border-b flex items-center justify-between',
              patientsToContact.length > 0
                ? 'bg-amber-50/70 border-amber-100'
                : 'border-[#E2E8F0]'
            )}
          >
            <div className="flex items-center gap-2.5">
              <BellRing
                className={cn(
                  'w-5 h-5',
                  patientsToContact.length > 0
                    ? 'text-amber-600'
                    : 'text-[#64748B]'
                )}
              />
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Patients to Contact
                </h3>
                <p className="text-xs text-[#64748B]">
                  Reminder date has arrived and not yet contacted
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-[#E2E8F0] text-[#0F172A]">
              {patientsToContact.length}
            </span>
          </div>

          <div className="divide-y divide-gray-100">
            {patientsToContact.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2 opacity-80" />
                <p className="text-sm font-medium text-[#0F172A]">
                  All caught up!
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  No pending patients waiting for a reminder call.
                </p>
              </div>
            ) : (
              patientsToContact.map((appt) => (
                <div key={appt.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedAppointment(appt)}
                      className="text-left min-w-0 flex-1 group"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[#0F172A] group-hover:text-[#2563EB] truncate">
                          {appt.patient?.full_name}
                        </span>
                        <span className="text-xs font-medium text-[#2563EB] shrink-0">
                          Follow-up #{appt.followup_number}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {FOLLOWUP_TYPE_LABELS[appt.followup_type]} · Due{' '}
                        <span className="font-medium text-[#0F172A]">
                          {formatDateTime(appt.appointment_date, appt.appointment_time)}
                        </span>
                      </p>
                    </button>

                    {appt.patient?.phone && (
                      <a
                        href={`tel:${appt.patient.phone}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-[#2563EB] text-xs font-medium hover:bg-blue-100 shrink-0"
                      >
                        <Phone className="w-3 h-3" />
                        Call
                      </a>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap gap-2">
                    <WhatsAppButton
                      appointment={appt}
                      variant="chip"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === appt.id}
                      onClick={() => handleMarkContacted(appt)}
                      className="h-9 text-xs border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    >
                      {busyId === appt.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <PhoneCall className="w-3.5 h-3.5" />
                      )}
                      Mark contacted
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === appt.id}
                      onClick={() => openReschedule(appt)}
                      className="h-9 text-xs"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      Reschedule
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelectedPatientId(appt.patient_id)}
                      className="h-9 text-xs text-[#64748B] hover:text-[#0F172A]"
                    >
                      <User className="w-3.5 h-3.5" />
                      Patient details
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Today's Appointments */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-5 h-5 text-[#2563EB]" />
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Today&apos;s Appointments
                </h3>
                <p className="text-xs text-[#64748B]">
                  Scheduled visits for today
                </p>
              </div>
            </div>
            <Link
              href="/calendar"
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              Open Calendar
            </Link>
          </div>

          <div className="divide-y divide-gray-100">
            {todayAppointments.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <Calendar className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-[#0F172A]">
                  No appointments today
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Schedule a follow-up whenever you are ready.
                </p>
              </div>
            ) : (
              todayAppointments.map((appt) => (
                <div
                  key={appt.id}
                  className="p-4 hover:bg-gray-50/70 transition-colors flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedAppointment(appt)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-[#0F172A] truncate">
                        {appt.patient?.full_name}
                      </span>
                      <span className="text-xs text-[#64748B] shrink-0">
                        {ordinal(appt.followup_number)}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {appt.appointment_time && (
                        <span className="font-semibold text-[#2563EB] mr-1.5">
                          {formatTime(appt.appointment_time)} ·
                        </span>
                      )}
                      {FOLLOWUP_TYPE_LABELS[appt.followup_type]}
                      {appt.patient?.phone ? ` · ${appt.patient.phone}` : ''}
                    </p>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    {appt.status !== 'completed' && (
                      <WhatsAppButton
                        appointment={appt}
                        variant="chip"
                        hideIfNoPhone
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedAppointment(appt)}
                      className="inline-flex items-center gap-1"
                    >
                      <span
                        className={cn(
                          'px-2.5 py-0.5 rounded-full text-xs font-medium',
                          STATUS_COLORS[appt.status]
                        )}
                      >
                        {STATUS_LABELS[appt.status]}
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-300" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Overdue Follow-ups */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div
            className={cn(
              'px-5 py-4 border-b flex items-center justify-between',
              overdueAppointments.length > 0
                ? 'bg-red-50/70 border-red-100'
                : 'border-[#E2E8F0]'
            )}
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle
                className={cn(
                  'w-5 h-5',
                  overdueAppointments.length > 0
                    ? 'text-red-600'
                    : 'text-[#64748B]'
                )}
              />
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Overdue Follow-ups
                </h3>
                <p className="text-xs text-[#64748B]">
                  Past follow-up date without completion
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-[#E2E8F0] text-[#0F172A]">
              {overdueAppointments.length}
            </span>
          </div>

          <div className="divide-y divide-gray-100">
            {overdueAppointments.length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-[#64748B]">
                No overdue follow-ups.
              </div>
            ) : (
              overdueAppointments.map((appt) => (
                <div
                  key={appt.id}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedAppointment(appt)}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="font-semibold text-sm text-[#0F172A] truncate">
                      {appt.patient?.full_name}{' '}
                      <span className="text-xs font-normal text-[#64748B]">
                        · Follow-up #{appt.followup_number}
                      </span>
                    </p>
                    <p className="text-xs text-red-600 font-medium mt-0.5">
                      Was due {formatDateTime(appt.appointment_date, appt.appointment_time)} ·{' '}
                      {FOLLOWUP_TYPE_LABELS[appt.followup_type]}
                    </p>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openReschedule(appt)}
                      className="h-8 text-xs"
                    >
                      Reschedule
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Upcoming Appointments (next 7 days) */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-[#2563EB]" />
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">
                  Upcoming Appointments
                </h3>
                <p className="text-xs text-[#64748B]">Next 7 days</p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-50 border border-[#E2E8F0] text-[#0F172A]">
              {upcomingAppointments.length}
            </span>
          </div>

          <div className="divide-y divide-gray-100">
            {upcomingAppointments.length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-[#64748B]">
                No upcoming appointments in the next 7 days.
              </div>
            ) : (
              upcomingAppointments.map((appt) => (
                <button
                  key={appt.id}
                  type="button"
                  onClick={() => setSelectedAppointment(appt)}
                  className="w-full p-4 text-left hover:bg-gray-50/70 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#0F172A] truncate">
                      {appt.patient?.full_name}
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Follow-up #{appt.followup_number} ·{' '}
                      {FOLLOWUP_TYPE_LABELS[appt.followup_type]}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-semibold text-[#2563EB] block">
                      {formatDate(appt.appointment_date)}
                      {appt.appointment_time ? ` · ${formatTime(appt.appointment_time)}` : ''}
                    </span>
                    <span
                      className={cn(
                        'inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-medium',
                        STATUS_COLORS[appt.status]
                      )}
                    >
                      {STATUS_LABELS[appt.status]}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Quick Reschedule Dialog */}
      <Dialog
        open={Boolean(rescheduleTarget)}
        onOpenChange={(o) => !o && setRescheduleTarget(null)}
      >
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reschedule Follow-up</DialogTitle>
            <DialogDescription>
              {rescheduleTarget?.patient?.full_name} — Follow-up #
              {rescheduleTarget?.followup_number}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitReschedule} className="space-y-4">
            <div className="space-y-2.5">
              <label
                htmlFor="dash-reschedule-date"
                className="text-sm font-medium text-[#0F172A] block"
              >
                New Follow-up Date &amp; Time
              </label>
              <div className="flex gap-2">
                <Input
                  id="dash-reschedule-date"
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  required
                  className="flex-1"
                />
                <Input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  aria-label="New appointment time"
                  className="w-32"
                />
              </div>
              {rescheduleTarget && newDate && (
                <p className="text-xs text-[#64748B]">
                  Reminder date will update to{' '}
                  <strong>
                    {formatDate(
                      calcReminderDate(newDate, rescheduleTarget.reminder_days)
                    )}
                  </strong>
                  .
                </p>
              )}
            </div>
            <div className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRescheduleTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={Boolean(busyId)}
                className="bg-[#2563EB] hover:bg-[#1E3A8A]"
              >
                {busyId ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Save New Date'
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Patient Detail Modal */}
      <PatientDetailModal
        patientId={selectedPatientId}
        open={Boolean(selectedPatientId)}
        onClose={() => setSelectedPatientId(null)}
      />

      {/* Appointment Detail Sheet */}
      <AppointmentDetailSheet
        appointment={selectedAppointment}
        open={Boolean(selectedAppointment)}
        onClose={() => setSelectedAppointment(null)}
        onUpdate={(updated) => {
          setSelectedAppointment(updated)
          router.refresh()
        }}
      />

      {/* Stat Card Details Dialog */}
      <Dialog
        open={Boolean(activeStat)}
        onOpenChange={(o) => !o && setActiveStatKey(null)}
      >
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col rounded-2xl">
          {activeStat && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <activeStat.icon className="w-5 h-5 text-[#2563EB]" />
                  <span>{activeStat.title}</span>
                  <span className="ml-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#2563EB]">
                    {activeStat.count}
                  </span>
                </DialogTitle>
                <DialogDescription>{activeStat.description}</DialogDescription>
              </DialogHeader>

              <div className="overflow-y-auto divide-y divide-gray-100 -mx-1 px-1">
                {activeStat.items.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto opacity-80" />
                    <p className="text-sm font-medium text-[#0F172A]">
                      No appointments in this category
                    </p>
                    <Button
                      asChild
                      size="sm"
                      className="bg-[#2563EB] hover:bg-[#1E3A8A]"
                    >
                      <Link href="/scheduler" onClick={() => setActiveStatKey(null)}>
                        <CalendarPlus className="w-4 h-4" />
                        Schedule Follow-up
                      </Link>
                    </Button>
                  </div>
                ) : (
                  activeStat.items.map((appt) => (
                    <div key={appt.id} className="py-3 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveStatKey(null)
                            setSelectedAppointment(appt)
                          }}
                          className="text-left min-w-0 flex-1 group"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-[#0F172A] group-hover:text-[#2563EB] truncate">
                              {appt.patient?.full_name}
                            </span>
                            <span className="text-xs font-medium text-[#2563EB]">
                              Follow-up #{appt.followup_number}
                            </span>
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-full text-[11px] font-medium',
                                STATUS_COLORS[appt.status]
                              )}
                            >
                              {STATUS_LABELS[appt.status]}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B] mt-1">
                            {formatDateTime(appt.appointment_date, appt.appointment_time)} ·{' '}
                            {FOLLOWUP_TYPE_LABELS[appt.followup_type]}
                          </p>
                          {appt.patient?.phone && (
                            <p className="text-xs text-[#64748B] mt-0.5">
                              {appt.patient.phone}
                            </p>
                          )}
                        </button>

                        {appt.patient?.phone && (
                          <a
                            href={`tel:${appt.patient.phone}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-[#2563EB] text-xs font-medium hover:bg-blue-100 shrink-0"
                          >
                            <Phone className="w-3 h-3" />
                            Call
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <WhatsAppButton appointment={appt} variant="chip" />
                        {appt.status !== 'contacted' && appt.status !== 'completed' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === appt.id}
                            onClick={() => handleMarkContacted(appt)}
                            className="h-8 text-xs border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            Mark contacted
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setActiveStatKey(null)
                            openReschedule(appt)
                          }}
                          className="h-8 text-xs"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          Reschedule
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setActiveStatKey(null)
                            setSelectedAppointment(appt)
                          }}
                          className="h-8 text-xs text-[#2563EB]"
                        >
                          Full details →
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ContactImportDialog
        open={importContactsOpen}
        onOpenChange={setImportContactsOpen}
        onImported={() => router.refresh()}
      />
    </div>
  )
}
