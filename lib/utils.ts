import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, parseISO, differenceInCalendarDays, addDays, subDays } from 'date-fns'
import { toZonedTime } from 'date-fns-tz'
import type { AppointmentStatus, FollowupType } from './supabase/types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ── Date helpers (Asia/Kolkata IST) ─────────────────────────────────────────

export const TZ = 'Asia/Kolkata'

/** Return today's date string in IST (YYYY-MM-DD) */
export function todayIST(): string {
  return format(toZonedTime(new Date(), TZ), 'yyyy-MM-dd')
}

/** Return tomorrow's date string in IST (YYYY-MM-DD) */
export function tomorrowIST(): string {
  return format(addDays(toZonedTime(new Date(), TZ), 1), 'yyyy-MM-dd')
}

/** Return date string N days from today in IST (YYYY-MM-DD) */
export function addDaysIST(days: number): string {
  return format(addDays(toZonedTime(new Date(), TZ), days), 'yyyy-MM-dd')
}

/** Format a date string for display (e.g. "30 Dec 2026") */
export function formatDate(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'd MMM yyyy')
  } catch {
    return dateStr
  }
}

/** Format a date string with day name (e.g. "Wed, 30 Dec 2026") */
export function formatDateWithDay(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'EEE, d MMM yyyy')
  } catch {
    return dateStr
  }
}

/** Format a date string for the input[type=date] value */
export function toInputDate(dateStr: string): string {
  return dateStr.substring(0, 10)
}

/** Calculate reminder date string given appointment date and days-before */
export function calcReminderDate(appointmentDate: string, daysBefore: number): string {
  try {
    const d = subDays(parseISO(appointmentDate), daysBefore)
    return format(d, 'yyyy-MM-dd')
  } catch {
    return appointmentDate
  }
}

/** How many calendar days until a date relative to today IST (negative = overdue) */
export function daysUntil(dateStr: string): number {
  return differenceInCalendarDays(parseISO(dateStr), parseISO(todayIST()))
}

export function isAppointmentToday(dateStr: string): boolean {
  return dateStr.substring(0, 10) === todayIST()
}

export function isAppointmentOverdue(dateStr: string): boolean {
  return dateStr.substring(0, 10) < todayIST()
}

// ── Status helpers ───────────────────────────────────────────────────────────

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled',
  contacted: 'Contacted',
  completed: 'Completed',
  rescheduled: 'Rescheduled',
  cancelled: 'Cancelled',
}

export const STATUS_COLORS: Record<AppointmentStatus, string> = {
  scheduled: 'bg-blue-100 text-blue-800',
  contacted: 'bg-amber-100 text-amber-800',
  completed: 'bg-green-100 text-green-800',
  rescheduled: 'bg-purple-100 text-purple-800',
  cancelled: 'bg-red-100 text-red-800',
}

export const STATUS_DOT: Record<AppointmentStatus, string> = {
  scheduled: 'bg-blue-500',
  contacted: 'bg-amber-500',
  completed: 'bg-green-500',
  rescheduled: 'bg-purple-500',
  cancelled: 'bg-red-500',
}

export const STATUS_CALENDAR_BOX: Record<AppointmentStatus, string> = {
  scheduled: 'bg-blue-50 text-[#1E3A8A] border-blue-200 border-l-[#2563EB]',
  contacted: 'bg-amber-50 text-amber-900 border-amber-200 border-l-amber-500',
  completed: 'bg-green-50 text-green-900 border-green-200 border-l-green-600',
  rescheduled: 'bg-purple-50 text-purple-900 border-purple-200 border-l-purple-600',
  cancelled: 'bg-red-50/70 text-red-700 border-red-200 border-l-red-500 opacity-75 line-through',
}

// ── Time Slot helpers (10:00 AM – 10:00 PM) ─────────────────────────────────

export interface TimeSlotOption {
  value: string // "HH:MM"
  label: string // "11:00 AM"
  shortLabel: string // "11 AM" / "11:30 AM"
  session: 'morning' | 'midday' | 'evening'
  isCore: boolean
}

export function formatTime(timeStr?: string | null): string {
  if (!timeStr) return ''
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return timeStr
  const hour24 = parseInt(match[1], 10)
  const minute = parseInt(match[2], 10)
  if (hour24 < 0 || hour24 > 23 || minute < 0 || minute > 59) return timeStr
  const period = hour24 >= 12 ? 'PM' : 'AM'
  const hour12 = hour24 % 12 || 12
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`
}

export function formatTimeShort(timeStr?: string | null): string {
  if (!timeStr) return ''
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})/)
  if (!match) return timeStr
  const hour24 = parseInt(match[1], 10)
  const minute = parseInt(match[2], 10)
  if (hour24 < 0 || hour24 > 23 || minute < 0 || minute > 59) return timeStr
  const suffix = hour24 >= 12 ? 'p' : 'a'
  const hour12 = hour24 % 12 || 12
  return minute === 0
    ? `${hour12}${suffix}`
    : `${hour12}:${String(minute).padStart(2, '0')}${suffix}`
}

export function normalizeTime(val?: string | null): string | null {
  if (!val) return null
  const trimmed = val.trim()
  const match = trimmed.match(/^([01]?\d|2[0-3]):([0-5]\d)/)
  if (!match) return null
  return `${match[1].padStart(2, '0')}:${match[2]}`
}

export function formatDateTime(dateStr: string, timeStr?: string | null): string {
  const formattedDate = formatDate(dateStr)
  const formattedTime = formatTime(timeStr)
  return formattedTime ? `${formattedDate} · ${formattedTime}` : formattedDate
}

export function sortAppointmentsByDateTime<
  T extends { appointment_date: string; appointment_time?: string | null; created_at?: string }
>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const dateCmp = a.appointment_date.localeCompare(b.appointment_date)
    if (dateCmp !== 0) return dateCmp
    const ta = a.appointment_time ?? '99:99'
    const tb = b.appointment_time ?? '99:99'
    const timeCmp = ta.localeCompare(tb)
    if (timeCmp !== 0) return timeCmp
    return (a.created_at ?? '').localeCompare(b.created_at ?? '')
  })
}

export const CLINIC_TIME_SLOTS: TimeSlotOption[] = (() => {
  const slots: TimeSlotOption[] = []
  for (let mins = 10 * 60; mins <= 22 * 60; mins += 30) {
    const h = Math.floor(mins / 60)
    const m = mins % 60
    const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    const label = formatTime(value)
    const period = h >= 12 ? 'PM' : 'AM'
    const h12 = h % 12 || 12
    const shortLabel = m === 0 ? `${h12} ${period}` : label
    const isMorningCore = mins >= 11 * 60 && mins <= 15 * 60
    const isEveningCore = mins >= 18 * 60 && mins <= 22 * 60
    const session: TimeSlotOption['session'] =
      mins <= 15 * 60 ? 'morning' : mins < 18 * 60 ? 'midday' : 'evening'
    slots.push({
      value,
      label,
      shortLabel,
      session,
      isCore: isMorningCore || isEveningCore,
    })
  }
  return slots
})()

// ── WhatsApp Helpers ──────────────────────────────────────────────────────────

/** Sanitize phone number into E.164 digits without '+'; defaults 10-digit numbers to Indian +91 */
export function formatWhatsAppPhone(phone?: string | null): string | null {
  if (!phone) return null
  let digits = phone.replace(/\D/g, '')
  if (!digits) return null
  if (digits.startsWith('00')) {
    digits = digits.slice(2)
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1)
  }
  if (digits.length === 10) {
    digits = `91${digits}`
  }
  if (digits.length < 10 || digits.length > 15) {
    return null
  }
  return digits
}

/** Validate that a phone number contains 10-15 usable digits */
export function isValidPhone(phone?: string | null): boolean {
  return Boolean(formatWhatsAppPhone(phone))
}

/** Clean formatting for storing phone numbers while preserving country code if entered */
export function normalizePhoneInput(phone?: string | null): string | null {
  if (!phone) return null
  const trimmed = phone.trim()
  if (!trimmed) return null
  const waDigits = formatWhatsAppPhone(trimmed)
  if (!waDigits) return trimmed
  if (trimmed.startsWith('+')) {
    return `+${trimmed.replace(/\D/g, '')}`
  }
  if (waDigits.length === 12 && waDigits.startsWith('91')) {
    return `+91 ${waDigits.slice(2, 7)} ${waDigits.slice(7)}`
  }
  return trimmed
}

export type WhatsAppLanguage = 'en' | 'mr'

export function buildWhatsAppDefaultMessage(
  appointmentDate: string,
  appointmentTime?: string | null,
  language: WhatsAppLanguage = 'en'
): string {
  const datePart = formatDateWithDay(appointmentDate)
  const timePart = formatTime(appointmentTime)

  if (language === 'mr') {
    const whenPart = timePart ? `${datePart} रोजी ${timePart} वाजता` : `${datePart} रोजी`
    return `सायली (हितायू) आयुर्वेदिक क्लिनिक येथे आपली अपॉइंटमेंट ${whenPart} निश्चित केली आहे. कृपया वेळ निश्चित करा. जर आपल्याला अपॉइंटमेंटची वेळ बदलायची असेल, तर कृपया WhatsApp वर लवकरात लवकर कळवा.`
  }

  const base = timePart
    ? `Your appointment at Saylee (Hitaayu) Ayurvedic Clinic is scheduled on ${datePart} at ${timePart}.`
    : `Your appointment at Saylee (Hitaayu) Ayurvedic Clinic is scheduled on ${datePart}.`
  return `${base} Please confirm the time. If you want to reschedule your appointment please inform ASAP on Whatsapp.`
}

export function buildWhatsAppUrl(sanitizedPhone: string, message: string): string {
  return `https://wa.me/${sanitizedPhone}?text=${encodeURIComponent(message)}`
}

// ── Follow-up type helpers ───────────────────────────────────────────────────

export const FOLLOWUP_TYPE_LABELS: Record<FollowupType, string> = {
  general: 'General appointment',
  medicine: 'Medicine follow-up',
  local_application: 'Local application follow-up',
  crushed_tablets: 'Crushed tablets / pudi follow-up',
  other: 'Other',
}

export const FOLLOWUP_TYPES: { value: FollowupType; label: string }[] = [
  { value: 'general', label: 'General appointment' },
  { value: 'medicine', label: 'Medicine follow-up' },
  { value: 'local_application', label: 'Local application follow-up' },
  { value: 'crushed_tablets', label: 'Crushed tablets / pudi follow-up' },
  { value: 'other', label: 'Other' },
]

// ── Ordinal number ────────────────────────────────────────────────────────────

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

// ── Debounce ──────────────────────────────────────────────────────────────────

export function debounce<T extends (...args: Parameters<T>) => void>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout>
  return ((...args: Parameters<T>) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), ms)
  }) as T
}
