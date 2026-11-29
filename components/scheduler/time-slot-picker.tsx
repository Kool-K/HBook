'use client'

import { useState, useEffect } from 'react'
import { Clock, Sun, Sunset, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  cn,
  CLINIC_TIME_SLOTS,
  formatTime,
  normalizeTime,
} from '@/lib/utils'

interface TimeSlotPickerProps {
  value: string
  onChange: (value: string) => void
  compact?: boolean
}

export function TimeSlotPicker({
  value,
  onChange,
  compact = false,
}: TimeSlotPickerProps) {
  const isPresetMatch = CLINIC_TIME_SLOTS.some((s) => s.value === value)
  const [showCustom, setShowCustom] = useState(
    Boolean(value && !isPresetMatch)
  )

  useEffect(() => {
    if (value && !CLINIC_TIME_SLOTS.some((s) => s.value === value)) {
      setShowCustom(true)
    }
  }, [value])

  const morningSlots = CLINIC_TIME_SLOTS.filter((s) => s.session === 'morning')
  const middaySlots = CLINIC_TIME_SLOTS.filter((s) => s.session === 'midday')
  const eveningSlots = CLINIC_TIME_SLOTS.filter((s) => s.session === 'evening')

  const renderSlotPill = (slot: (typeof CLINIC_TIME_SLOTS)[number]) => {
    const selected = value === slot.value
    return (
      <button
        key={slot.value}
        type="button"
        onClick={() => {
          setShowCustom(false)
          onChange(selected ? '' : slot.value)
        }}
        className={cn(
          'px-2.5 py-2 rounded-xl text-xs font-medium border transition-all text-center select-none',
          'min-h-[38px] flex items-center justify-center',
          selected
            ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-sm ring-2 ring-[#2563EB]/20 font-semibold'
            : slot.isCore
              ? 'bg-[#EFF6FF]/60 border-blue-200 text-[#1E3A8A] hover:bg-[#EFF6FF] hover:border-[#2563EB]'
              : 'bg-white border-dashed border-[#E2E8F0] text-[#64748B] hover:bg-gray-50 hover:text-[#0F172A]'
        )}
      >
        {slot.label}
      </button>
    )
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm font-medium text-[#0F172A] flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
          Time Slot{' '}
          <span className="text-xs text-[#64748B] font-normal">(optional)</span>
        </Label>

        <div className="flex items-center gap-2">
          {value ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] bg-[#EFF6FF] px-2.5 py-0.5 rounded-full">
              {formatTime(value)}
              <button
                type="button"
                onClick={() => {
                  onChange('')
                  setShowCustom(false)
                }}
                className="ml-0.5 hover:text-[#1E3A8A]"
                aria-label="Clear selected time"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ) : (
            <span className="text-[11px] text-[#64748B]">
              Core: 11 AM–3 PM &amp; 6–10 PM
            </span>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-3 space-y-3">
        {/* Morning Session (10:00 AM - 3:00 PM; Core highlighted 11:00 AM - 3:00 PM) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#0F172A] flex items-center gap-1">
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              Morning Session
            </span>
            <span className="text-[#2563EB] font-medium bg-blue-50 px-2 py-0.5 rounded-full">
              Core: 11:00 AM – 3:00 PM
            </span>
          </div>
          <div
            className={cn(
              'grid gap-1.5',
              compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-4'
            )}
          >
            {morningSlots.map(renderSlotPill)}
          </div>
        </div>

        {/* Mid-day / Extended Hours (3:30 PM - 5:30 PM) */}
        <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0]/80">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#64748B]">
              Afternoon (Extended)
            </span>
            <span className="text-[#64748B]">3:30 PM – 5:30 PM</span>
          </div>
          <div
            className={cn(
              'grid gap-1.5',
              compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-5'
            )}
          >
            {middaySlots.map(renderSlotPill)}
          </div>
        </div>

        {/* Evening Session (6:00 PM - 10:00 PM; All Core Hours) */}
        <div className="space-y-1.5 pt-1 border-t border-[#E2E8F0]/80">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#0F172A] flex items-center gap-1">
              <Sunset className="w-3.5 h-3.5 text-indigo-500" />
              Evening Session
            </span>
            <span className="text-[#2563EB] font-medium bg-blue-50 px-2 py-0.5 rounded-full">
              Core: 6:00 PM – 10:00 PM
            </span>
          </div>
          <div
            className={cn(
              'grid gap-1.5',
              compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-4'
            )}
          >
            {eveningSlots.map(renderSlotPill)}
          </div>
        </div>

        {/* Custom / Freehand Time Toggle & Input */}
        <div className="pt-2 border-t border-[#E2E8F0]/80 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCustom((v) => !v)}
            className={cn(
              'text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors',
              showCustom
                ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1E3A8A]'
                : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]'
            )}
          >
            {showCustom ? 'Hide custom time' : '+ Custom / freehand time'}
          </button>

          {showCustom && (
            <div className="flex items-center gap-2">
              <Input
                type="time"
                value={value}
                onChange={(e) => {
                  const normalized = normalizeTime(e.target.value)
                  onChange(normalized ?? e.target.value)
                }}
                aria-label="Custom appointment time"
                className="h-9 w-36 bg-white text-sm"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
