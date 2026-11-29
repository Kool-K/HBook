'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  Calendar,
  Bell,
  Phone,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PatientSearch } from './patient-search'
import { TimeSlotPicker } from './time-slot-picker'
import {
  cn,
  tomorrowIST,
  addDaysIST,
  formatDate,
  formatDateWithDay,
  formatTime,
  formatDateTime,
  calcReminderDate,
  FOLLOWUP_TYPES,
  ordinal,
} from '@/lib/utils'
import type {
  AppointmentWithPatient,
  FollowupType,
  Patient,
} from '@/lib/supabase/types'
import { toast } from '@/components/ui/use-toast'

interface AppointmentFormProps {
  editAppointment?: AppointmentWithPatient | null
  defaultPatient?: Patient | null
  defaultDate?: string
  onSuccess?: () => void
}

type ReminderPreset = '1' | '5' | 'custom'

export function AppointmentForm({
  editAppointment = null,
  defaultPatient = null,
  defaultDate,
  onSuccess,
}: AppointmentFormProps) {
  const router = useRouter()
  const isEditing = Boolean(editAppointment)

  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(
    editAppointment?.patient ?? defaultPatient ?? null
  )
  const [patientName, setPatientName] = useState(
    editAppointment?.patient?.full_name ?? defaultPatient?.full_name ?? ''
  )
  const [patientPhone, setPatientPhone] = useState(
    editAppointment?.patient?.phone ?? defaultPatient?.phone ?? ''
  )
  const [followupType, setFollowupType] = useState<FollowupType>(
    editAppointment?.followup_type ?? 'general'
  )
  const [appointmentDate, setAppointmentDate] = useState(
    editAppointment?.appointment_date ?? defaultDate ?? tomorrowIST()
  )
  const [appointmentTime, setAppointmentTime] = useState(
    editAppointment?.appointment_time ?? ''
  )

  const initialReminderDays = editAppointment?.reminder_days ?? 5
  const initialPreset: ReminderPreset =
    initialReminderDays === 1
      ? '1'
      : initialReminderDays === 5
        ? '5'
        : 'custom'

  const [reminderPreset, setReminderPreset] =
    useState<ReminderPreset>(initialPreset)
  const [customReminderDays, setCustomReminderDays] = useState(
    String(initialReminderDays)
  )
  const [notes, setNotes] = useState(editAppointment?.notes ?? '')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [duplicatePatient, setDuplicatePatient] = useState<Patient | null>(null)
  const [nextFollowupNum, setNextFollowupNum] = useState<number | null>(
    editAppointment?.followup_number ?? null
  )
  const [savedSummary, setSavedSummary] = useState<{
    patientName: string
    followupNumber: number
    appointmentDate: string
    appointmentTime: string
    reminderDate: string
  } | null>(null)

  // Sync when editAppointment or defaultPatient props change
  useEffect(() => {
    if (editAppointment) {
      setSelectedPatient(editAppointment.patient)
      setPatientName(editAppointment.patient?.full_name ?? '')
      setPatientPhone(editAppointment.patient?.phone ?? '')
      setFollowupType(editAppointment.followup_type)
      setAppointmentDate(editAppointment.appointment_date)
      setAppointmentTime(editAppointment.appointment_time ?? '')
      const d = editAppointment.reminder_days
      setReminderPreset(d === 1 ? '1' : d === 5 ? '5' : 'custom')
      setCustomReminderDays(String(d))
      setNotes(editAppointment.notes ?? '')
      setNextFollowupNum(editAppointment.followup_number)
    } else if (defaultPatient) {
      setSelectedPatient(defaultPatient)
      setPatientName(defaultPatient.full_name)
      setPatientPhone(defaultPatient.phone ?? '')
    }
  }, [editAppointment, defaultPatient])

  useEffect(() => {
    if (!editAppointment && defaultDate) {
      setAppointmentDate(defaultDate)
    }
  }, [defaultDate, editAppointment])

  // Fetch predicted next follow-up number when a patient is selected
  useEffect(() => {
    if (isEditing || !selectedPatient?.id) {
      if (!isEditing) setNextFollowupNum(null)
      return
    }
    let cancelled = false
    fetch(`/api/patients/${selectedPatient.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        const hist = (data.history ?? []) as Array<{ followup_number: number }>
        const maxNum = hist.reduce(
          (max, item) => Math.max(max, item.followup_number),
          0
        )
        setNextFollowupNum(maxNum + 1)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [selectedPatient?.id, isEditing])

  const effectiveReminderDays =
    reminderPreset === '1'
      ? 1
      : reminderPreset === '5'
        ? 5
        : Math.max(0, Math.min(365, parseInt(customReminderDays || '0', 10) || 0))

  const computedReminderDate = calcReminderDate(
    appointmentDate,
    effectiveReminderDays
  )

  const handleSelectPatient = (patient: Patient | null) => {
    setSelectedPatient(patient)
    setDuplicatePatient(null)
    if (patient) {
      setPatientName(patient.full_name)
      setPatientPhone(patient.phone ?? '')
    } else {
      setPatientPhone('')
    }
  }

  const createPatient = async (force = false): Promise<Patient> => {
    const res = await fetch('/api/patients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: patientName.trim(),
        phone: patientPhone.trim() || undefined,
        force,
      }),
    })

    const data = await res.json()

    if (res.status === 409 && data.existingPatient) {
      setDuplicatePatient(data.existingPatient)
      throw new Error('DUPLICATE_PATIENT')
    }

    if (!res.ok) {
      throw new Error(data.error || 'Failed to create patient')
    }

    return data.patient as Patient
  }

  const saveAppointmentForPatient = async (patient: Patient) => {
    // Update phone if an existing patient had no phone and doctor entered one
    if (patient.id && !patient.phone && patientPhone.trim()) {
      await fetch(`/api/patients/${patient.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: patientPhone.trim() }),
      }).catch(() => {})
    }

    if (isEditing && editAppointment) {
      const dateChanged = editAppointment.appointment_date !== appointmentDate
      const res = await fetch(`/api/appointments/${editAppointment.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          followup_type: followupType,
          appointment_date: appointmentDate,
          appointment_time: appointmentTime || null,
          reminder_days: effectiveReminderDays,
          notes,
          status: dateChanged ? 'rescheduled' : editAppointment.status,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update appointment')

      toast({
        variant: 'success',
        title: 'Appointment updated',
        description: `${patient.full_name} — Follow-up #${data.appointment.followup_number} on ${formatDateTime(appointmentDate, appointmentTime)}`,
      })
      router.push('/scheduler')
      router.refresh()
      onSuccess?.()
      return
    }

    const res = await fetch('/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: patient.id,
        followup_type: followupType,
        appointment_date: appointmentDate,
        appointment_time: appointmentTime || null,
        reminder_days: effectiveReminderDays,
        notes,
      }),
    })

    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save appointment')
    }

    const assignedNum = data.followup_number as number
    const remDate = data.reminder_date as string

    setSavedSummary({
      patientName: patient.full_name,
      followupNumber: assignedNum,
      appointmentDate,
      appointmentTime,
      reminderDate: remDate || computedReminderDate,
    })

    toast({
      variant: 'success',
      title: `Follow-up #${assignedNum} scheduled`,
      description: `${patient.full_name} on ${formatDateTime(appointmentDate, appointmentTime)}`,
    })

    // Keep form clean and fast for next entry
    setNotes('')
    setSelectedPatient(null)
    setPatientName('')
    setPatientPhone('')
    setNextFollowupNum(null)
    setFollowupType('general')
    setReminderPreset('5')
    setAppointmentDate(tomorrowIST())
    setAppointmentTime('')

    router.refresh()
    onSuccess?.()
  }

  const handleSubmit = async (e: React.FormEvent, forceCreate = false) => {
    e.preventDefault()
    setError(null)
    setSavedSummary(null)

    if (!selectedPatient && !patientName.trim()) {
      setError('Please enter or select a patient name.')
      return
    }

    if (!appointmentDate) {
      setError('Please select a follow-up date.')
      return
    }

    setLoading(true)
    try {
      let patient = selectedPatient
      if (!patient) {
        patient = await createPatient(forceCreate)
      }
      await saveAppointmentForPatient(patient)
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_PATIENT') {
        // Handled by duplicatePatient banner
      } else {
        setError(err instanceof Error ? err.message : 'Could not save appointment')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2 mb-5">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">
            {isEditing ? 'Edit Follow-up' : 'Schedule Follow-up'}
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            {isEditing
              ? `Updating Follow-up #${editAppointment?.followup_number} (in IST)`
              : 'Quickly add a patient follow-up in under 20 seconds'}
          </p>
        </div>

        {nextFollowupNum && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] border border-blue-200 px-3 py-1 text-xs font-semibold text-[#1E3A8A]">
            <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
            Follow-up #{nextFollowupNum}
          </span>
        )}
      </div>

      {/* Success Banner */}
      {savedSummary && (
        <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-3.5 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
          <div className="text-sm text-green-900">
            <p className="font-semibold">
              {ordinal(savedSummary.followupNumber)} follow-up saved for{' '}
              {savedSummary.patientName}
            </p>
            <p className="text-xs text-green-700 mt-0.5">
              Visit: {formatDate(savedSummary.appointmentDate)}
              {savedSummary.appointmentTime ? ` at ${formatTime(savedSummary.appointmentTime)}` : ''} · Reminder:{' '}
              {formatDate(savedSummary.reminderDate)}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-4">
        {/* 1. Patient Name */}
        <div className="space-y-1.5">
          <Label className="text-sm font-medium text-[#0F172A]">
            Patient Name <span className="text-red-500">*</span>
          </Label>
          {isEditing ? (
            <div className="px-3 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-medium text-[#0F172A]">
              {patientName}
            </div>
          ) : (
            <PatientSearch
              value={patientName}
              selectedPatient={selectedPatient}
              onSelect={handleSelectPatient}
              onNameChange={(name) => {
                setPatientName(name)
                setDuplicatePatient(null)
              }}
            />
          )}
        </div>

        {/* Duplicate Patient Prevention Prompt */}
        {duplicatePatient && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2 text-amber-900 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Patient &ldquo;{duplicatePatient.full_name}&rdquo; already exists
                  {duplicatePatient.phone ? ` (${duplicatePatient.phone})` : ''}.
                </p>
                <p className="text-amber-700 mt-0.5">
                  Use the existing patient to keep their follow-up history continuous, or
                  create a separate patient record.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => handleSelectPatient(duplicatePatient)}
                className="bg-[#2563EB] hover:bg-[#1E3A8A] text-xs h-8"
              >
                Use Existing Patient
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={(e) => handleSubmit(e, true)}
                className="text-xs h-8 bg-white"
              >
                Create Separate Record
              </Button>
            </div>
          </div>
        )}

        {/* 2. Patient Phone (shown for new patient or when existing has no phone) */}
        {!isEditing && (!selectedPatient || !selectedPatient.phone) && (
          <div className="space-y-1.5">
            <Label htmlFor="patient-phone" className="text-sm font-medium text-[#0F172A]">
              Phone Number <span className="text-xs text-[#64748B] font-normal">(optional)</span>
            </Label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
              <Input
                id="patient-phone"
                type="tel"
                inputMode="tel"
                placeholder="e.g. +91 98765 43210"
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                className="pl-9 h-11"
              />
            </div>
          </div>
        )}

        {/* 3. Follow-up Type */}
        <div className="space-y-1.5">
          <Label htmlFor="followup-type" className="text-sm font-medium text-[#0F172A]">
            Follow-up Type
          </Label>
          <Select
            value={followupType}
            onValueChange={(val) => setFollowupType(val as FollowupType)}
          >
            <SelectTrigger id="followup-type" className="h-11 rounded-xl">
              <SelectValue placeholder="Select follow-up type" />
            </SelectTrigger>
            <SelectContent>
              {FOLLOWUP_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 4. Follow-up Date */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="appointment-date" className="text-sm font-medium text-[#0F172A]">
              Follow-up Date <span className="text-red-500">*</span>
            </Label>
            <span className="text-xs font-medium text-[#2563EB]">
              {appointmentDate ? formatDateWithDay(appointmentDate) : ''} (IST)
            </span>
          </div>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B] pointer-events-none" />
            <Input
              id="appointment-date"
              type="date"
              required
              value={appointmentDate}
              onChange={(e) => setAppointmentDate(e.target.value)}
              className="pl-9 h-11"
            />
          </div>
          {/* Quick date chips for <20s scheduling */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {[
              { label: '+1 wk', days: 7 },
              { label: '+2 wks', days: 14 },
              { label: '+3 wks', days: 21 },
              { label: '+1 mo', days: 30 },
            ].map((chip) => {
              const target = addDaysIST(chip.days)
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setAppointmentDate(target)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors',
                    appointmentDate === target
                      ? 'bg-[#EFF6FF] border-blue-300 text-[#2563EB]'
                      : 'bg-white border-[#E2E8F0] text-[#64748B] hover:bg-gray-50'
                  )}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* 4b. Time Slot Picker (Topmate-style) */}
        <TimeSlotPicker value={appointmentTime} onChange={setAppointmentTime} />

        {/* 5. Reminder Preference */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-[#0F172A]">
            Reminder Preference
          </Label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { value: '1' as const, label: '1 day before' },
              { value: '5' as const, label: '5 days before' },
              { value: 'custom' as const, label: 'Custom' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setReminderPreset(opt.value)}
                className={cn(
                  'py-2.5 px-2 rounded-xl text-xs font-medium border transition-colors text-center',
                  reminderPreset === opt.value
                    ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1E3A8A] ring-1 ring-[#2563EB]'
                    : 'bg-white border-[#E2E8F0] text-[#64748B] hover:bg-gray-50'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {reminderPreset === 'custom' && (
            <div className="flex items-center gap-2 pt-1">
              <Input
                type="number"
                min={0}
                max={365}
                value={customReminderDays}
                onChange={(e) => setCustomReminderDays(e.target.value)}
                className="w-24 h-10"
                aria-label="Custom days before appointment"
              />
              <span className="text-xs text-[#64748B]">days before appointment</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 text-xs text-[#64748B] bg-[#F8FAFC] px-3 py-2 rounded-xl border border-[#E2E8F0]">
            <Bell className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
            <span>
              Reminder on{' '}
              <strong className="text-[#0F172A]">
                {formatDate(computedReminderDate)}
              </strong>{' '}
              ({effectiveReminderDays} day{effectiveReminderDays === 1 ? '' : 's'}{' '}
              before)
            </span>
          </div>
        </div>

        {/* 6. Notes */}
        <div className="space-y-1.5">
          <Label htmlFor="appointment-notes" className="text-sm font-medium text-[#0F172A]">
            Notes <span className="text-xs text-[#64748B] font-normal">(optional)</span>
          </Label>
          <Textarea
            id="appointment-notes"
            maxLength={500}
            rows={2}
            placeholder="Brief follow-up note…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="resize-none"
          />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          {isEditing && (
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push('/scheduler')}
              className="h-11"
            >
              Cancel Edit
            </Button>
          )}
          <Button
            type="submit"
            disabled={loading}
            className="flex-1 h-11 bg-[#2563EB] hover:bg-[#1E3A8A] text-white font-semibold rounded-xl"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving…
              </span>
            ) : isEditing ? (
              'Save Changes'
            ) : (
              'Save Follow-up'
            )}
          </Button>
        </div>
      </form>
    </div>
  )
}
