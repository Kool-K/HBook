'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Search, User, Phone, Loader2, CalendarPlus } from 'lucide-react'
import Link from 'next/link'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { Patient } from '@/lib/supabase/types'

interface GlobalSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectPatient: (patientId: string) => void
}

export function GlobalSearchDialog({
  open,
  onOpenChange,
  onSelectPatient,
}: GlobalSearchDialogProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Patient[]>([])
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const runSearch = useCallback(async (q: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/patients?q=${encodeURIComponent(q.trim())}`)
      if (res.ok) {
        const data = await res.json()
        setResults(data.patients ?? [])
        setActiveIndex(0)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => runSearch(query), 250)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [query, open, runSearch])

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (results.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => (i + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => (i - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const chosen = results[activeIndex]
      if (chosen) {
        onOpenChange(false)
        onSelectPatient(chosen.id)
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden rounded-2xl">
        <DialogHeader className="px-4 pt-4 pb-2 border-b border-[#E2E8F0]">
          <DialogTitle className="text-base">Search Patients</DialogTitle>
          <DialogDescription className="text-xs">
            Search by patient name or phone number
          </DialogDescription>
        </DialogHeader>

        <div className="p-3 border-b border-[#E2E8F0]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type patient name or phone…"
              className="pl-9 h-10"
              aria-label="Global patient search"
            />
            {loading && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[#2563EB]" />
            )}
          </div>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
          {!loading && results.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <p className="text-sm font-medium text-[#0F172A]">
                {query.trim() ? 'No matching patients found' : 'No patients yet'}
              </p>
              <Link
                href="/scheduler"
                onClick={() => onOpenChange(false)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                Add a patient in Scheduler
              </Link>
            </div>
          ) : (
            results.map((patient, index) => (
              <button
                key={patient.id}
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onSelectPatient(patient.id)
                }}
                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                  index === activeIndex ? 'bg-[#EFF6FF]' : 'hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-[#2563EB] flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {patient.full_name}
                    </p>
                    {patient.phone && (
                      <p className="text-xs text-[#64748B] flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3" />
                        {patient.phone}
                      </p>
                    )}
                  </div>
                </div>
                <span className="text-xs font-medium text-[#2563EB] shrink-0">
                  History →
                </span>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
