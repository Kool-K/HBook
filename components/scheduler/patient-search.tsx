'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { Search, X, UserPlus, User } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Patient } from '@/lib/supabase/types'

interface PatientSearchProps {
  value: string
  onSelect: (patient: Patient | null) => void
  onNameChange: (name: string) => void
  selectedPatient: Patient | null
}

export function PatientSearch({ value, onSelect, onNameChange, selectedPatient }: PatientSearchProps) {
  const [results, setResults] = useState<Patient[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const search = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([])
      setOpen(false)
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`/api/patients?q=${encodeURIComponent(q)}`)
      if (res.ok) {
        const json = await res.json()
        setResults(json.patients ?? [])
        setOpen(true)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedPatient) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => search(value), 300)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [value, selectedPatient, search])

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const hasExactMatch = results.some(p => p.full_name.toLowerCase() === value.toLowerCase())

  if (selectedPatient) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50">
        <User className="w-4 h-4 text-blue-600 shrink-0" />
        <div className="flex-1 min-w-0">
          <span className="font-medium text-blue-900 truncate block">{selectedPatient.full_name}</span>
          {selectedPatient.phone && (
            <span className="text-xs text-blue-600">{selectedPatient.phone}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => { onSelect(null); onNameChange('') }}
          className="p-0.5 rounded hover:bg-blue-100 text-blue-500 hover:text-blue-700 transition-colors"
          aria-label="Clear selected patient"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          type="text"
          value={value}
          onChange={e => { onNameChange(e.target.value); setOpen(true) }}
          onFocus={() => { if (value.trim() && results.length) setOpen(true) }}
          placeholder="Search patient by name or phone…"
          autoComplete="off"
          className={cn(
            'w-full pl-9 pr-4 py-2.5 rounded-lg border border-gray-200 bg-white',
            'text-sm placeholder:text-gray-400',
            'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
            'transition-shadow'
          )}
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      {open && value.trim() && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden">
          {results.map(patient => (
            <button
              key={patient.id}
              type="button"
              onMouseDown={e => {
                e.preventDefault()
                onSelect(patient)
                setOpen(false)
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50 transition-colors"
            >
              <User className="w-4 h-4 text-gray-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium text-gray-900 text-sm truncate">{patient.full_name}</div>
                {patient.phone && (
                  <div className="text-xs text-gray-500">{patient.phone}</div>
                )}
              </div>
            </button>
          ))}

          {!hasExactMatch && (
            <button
              type="button"
              onMouseDown={e => {
                e.preventDefault()
                // Signal: create new with this name
                onSelect(null)
                onNameChange(value)
                setOpen(false)
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-green-50 border-t border-gray-100 transition-colors"
            >
              <UserPlus className="w-4 h-4 text-green-600 shrink-0" />
              <span className="text-sm text-green-700 font-medium">
                Create new patient: <span className="font-semibold">&ldquo;{value}&rdquo;</span>
              </span>
            </button>
          )}

          {results.length === 0 && value.trim() && !loading && (
            <div className="px-3 py-2.5 text-sm text-gray-500">No existing patients matched</div>
          )}
        </div>
      )}
    </div>
  )
}
