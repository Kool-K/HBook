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
import {
  Phone,
  CalendarPlus,
  History,
  Loader2,
  User,
  CheckCircle2,
} from 'lucide-react'
import {
  cn,
  formatDateTime,
  FOLLOWUP_TYPE_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
  ordinal,
} from '@/lib/utils'
import type { Appointment, Patient } from '@/lib/supabase/types'

interface PatientDetailModalProps {
  patientId: string | null
  open: boolean
  onClose: () => void
}

export function PatientDetailModal({
  patientId,
  open,
  onClose,
}: PatientDetailModalProps) {
  const [patient, setPatient] = useState<Patient | null>(null)
  const [history, setHistory] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchPatientDetails = useCallback(async (id: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/patients/${id}`)
      if (!res.ok) throw new Error('Could not load patient details')
      const data = await res.json()
      setPatient(data.patient)
      setHistory(data.history ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open && patientId) {
      fetchPatientDetails(patientId)
    }
  }, [open, patientId, fetchPatientDetails])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-lg">
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-blue-50 text-blue-600">
              <User className="w-5 h-5" />
            </span>
            <span>{patient?.full_name ?? 'Patient Details'}</span>
          </DialogTitle>
          <DialogDescription>
            Follow-up history and contact details
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-gray-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin mr-2" />
            Loading patient history…
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">
            {error}
          </div>
        ) : patient ? (
          <div className="space-y-5">
            {/* Contact card */}
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#64748B] uppercase tracking-wide">
                  Contact Number
                </p>
                {patient.phone ? (
                  <a
                    href={`tel:${patient.phone}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:underline mt-1"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {patient.phone}
                  </a>
                ) : (
                  <p className="text-sm text-[#64748B] mt-1">Not provided</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-[#64748B] uppercase tracking-wide">
                  Total Visits
                </p>
                <p className="text-lg font-bold text-[#0F172A] mt-0.5">
                  {history.length}
                </p>
              </div>
            </div>

            {/* Follow-up history */}
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B] uppercase tracking-wide mb-2.5">
                <History className="w-3.5 h-3.5" />
                Follow-up History
              </div>

              {history.length === 0 ? (
                <div className="text-center py-6 text-sm text-[#64748B] bg-gray-50 rounded-xl">
                  No follow-ups recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {history.map((item) => (
                    <Link
                      key={item.id}
                      href={`/scheduler?edit=${item.id}`}
                      onClick={onClose}
                      className="block rounded-xl border border-[#E2E8F0] p-3 hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#0F172A]">
                          Follow-up {item.followup_number} ({ordinal(item.followup_number)})
                        </span>
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-xs font-medium',
                            STATUS_COLORS[item.status]
                          )}
                        >
                          {STATUS_LABELS[item.status]}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1 text-xs text-[#64748B]">
                        <span>{FOLLOWUP_TYPE_LABELS[item.followup_type]}</span>
                        <span className="font-medium text-[#0F172A]">
                          {formatDateTime(item.appointment_date, item.appointment_time)}
                        </span>
                      </div>
                      {item.notes && (
                        <p className="text-xs text-[#64748B] mt-1.5 line-clamp-2 italic">
                          {item.notes}
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Footer CTA */}
            <div className="flex gap-2 pt-1">
              <Button asChild className="flex-1 bg-[#2563EB] hover:bg-[#1E3A8A]">
                <Link href={`/scheduler?patient=${patient.id}`} onClick={onClose}>
                  <CalendarPlus className="w-4 h-4" />
                  Schedule Follow-up
                </Link>
              </Button>
              <Button variant="outline" onClick={onClose}>
                <CheckCircle2 className="w-4 h-4 hidden" />
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
