'use client'

import { useState, useEffect, useCallback } from 'react'
import type { AppointmentStatus, AppointmentWithPatient } from '@/lib/supabase/types'

interface UseAppointmentsOptions {
  from?: string
  to?: string
  date?: string
  limit?: number
  autoFetch?: boolean
}

export function useAppointments(options: UseAppointmentsOptions = {}) {
  const { from, to, date, limit, autoFetch = true } = options
  const [appointments, setAppointments] = useState<AppointmentWithPatient[]>([])
  const [loading, setLoading] = useState(autoFetch)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (from) params.set('from', from)
      if (to) params.set('to', to)
      if (date) params.set('date', date)
      if (limit) params.set('limit', String(limit))

      const res = await fetch(`/api/appointments?${params.toString()}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || 'Failed to load appointments')
      }
      const json = await res.json()
      const list = Array.isArray(json) ? json : (json.appointments ?? [])
      setAppointments(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }, [from, to, date, limit])

  useEffect(() => {
    if (autoFetch) {
      refresh()
    }
  }, [autoFetch, refresh])

  const updateStatus = useCallback(async (id: string, status: AppointmentStatus) => {
    const res = await fetch(`/api/appointments/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error || 'Failed to update appointment')
    }
    const json = await res.json()
    const updated: AppointmentWithPatient = json.appointment
    setAppointments((prev) => prev.map((a) => (a.id === id ? updated : a)))
    return updated
  }, [])

  return {
    appointments,
    loading,
    error,
    refresh,
    updateStatus,
  }
}
