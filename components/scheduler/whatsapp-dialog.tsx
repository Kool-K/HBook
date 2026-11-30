'use client'

import { useState, useEffect } from 'react'
import { MessageCircle, ExternalLink, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  cn,
  formatWhatsAppPhone,
  buildWhatsAppDefaultMessage,
  buildWhatsAppUrl,
  formatDateWithDay,
  formatTime,
  type WhatsAppLanguage,
} from '@/lib/utils'
import type { AppointmentWithPatient } from '@/lib/supabase/types'

interface WhatsAppButtonProps {
  appointment: AppointmentWithPatient
  variant?: 'button' | 'chip'
  hideIfNoPhone?: boolean
  className?: string
}

export function WhatsAppButton({
  appointment,
  variant = 'button',
  hideIfNoPhone = false,
  className,
}: WhatsAppButtonProps) {
  const [open, setOpen] = useState(false)
  const [language, setLanguage] = useState<WhatsAppLanguage>('en')
  const sanitizedPhone = formatWhatsAppPhone(appointment.patient?.phone)
  const defaultMessage = buildWhatsAppDefaultMessage(
    appointment.appointment_date,
    appointment.appointment_time,
    language
  )
  const [message, setMessage] = useState(defaultMessage)

  useEffect(() => {
    if (open) {
      setMessage(
        buildWhatsAppDefaultMessage(
          appointment.appointment_date,
          appointment.appointment_time,
          language
        )
      )
    }
  }, [open, appointment.appointment_date, appointment.appointment_time, language])

  if (!sanitizedPhone && hideIfNoPhone) {
    return null
  }

  const handleLanguageSwitch = (nextLang: WhatsAppLanguage) => {
    setLanguage(nextLang)
    setMessage(
      buildWhatsAppDefaultMessage(
        appointment.appointment_date,
        appointment.appointment_time,
        nextLang
      )
    )
  }

  const whatsappUrl = sanitizedPhone
    ? buildWhatsAppUrl(sanitizedPhone, message.trim() || defaultMessage)
    : '#'

  const triggerButton =
    variant === 'chip' ? (
      <button
        type="button"
        disabled={!sanitizedPhone}
        title={
          sanitizedPhone
            ? `Message ${appointment.patient?.full_name} on WhatsApp`
            : 'Add patient phone number to send WhatsApp'
        }
        onClick={(e) => {
          e.stopPropagation()
          if (sanitizedPhone) setOpen(true)
        }}
        className={cn(
          'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors',
          sanitizedPhone
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            : 'border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed',
          className
        )}
      >
        <MessageCircle className="w-3.5 h-3.5" />
        Send WhatsApp
      </button>
    ) : (
      <Button
        type="button"
        variant="outline"
        disabled={!sanitizedPhone}
        title={
          sanitizedPhone
            ? `Send WhatsApp message to ${appointment.patient?.phone}`
            : 'Save a patient phone number to send WhatsApp'
        }
        onClick={(e) => {
          e.stopPropagation()
          if (sanitizedPhone) setOpen(true)
        }}
        className={cn(
          'h-11',
          sanitizedPhone
            ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100'
            : 'opacity-60 cursor-not-allowed',
          className
        )}
      >
        <MessageCircle className="w-4 h-4" />
        {sanitizedPhone ? 'Send WhatsApp' : 'No Phone for WhatsApp'}
      </Button>
    )

  return (
    <>
      {triggerButton}

      {sanitizedPhone && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent
            className="max-w-md rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <DialogHeader className="text-left pr-6">
              <DialogTitle className="flex items-center gap-2 text-lg text-left">
                <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </span>
                <span>Send WhatsApp Reminder</span>
              </DialogTitle>
              <DialogDescription className="text-left">
                To {appointment.patient?.full_name} (+{sanitizedPhone}) ·{' '}
                {formatDateWithDay(appointment.appointment_date)}
                {appointment.appointment_time
                  ? ` at ${formatTime(appointment.appointment_time)}`
                  : ''}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              {/* Language Toggle Pill */}
              <div className="flex items-center justify-between gap-2">
                <div
                  className="inline-flex items-center rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-0.5"
                  role="group"
                  aria-label="Message language"
                >
                  <button
                    type="button"
                    onClick={() => handleLanguageSwitch('en')}
                    className={cn(
                      'px-3 py-1 rounded-lg text-xs font-semibold transition-colors',
                      language === 'en'
                        ? 'bg-white text-[#2563EB] shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    )}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageSwitch('mr')}
                    className={cn(
                      'px-3 py-1 rounded-lg text-xs font-semibold transition-colors',
                      language === 'mr'
                        ? 'bg-white text-[#2563EB] shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    )}
                  >
                    मराठी
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setMessage(
                      buildWhatsAppDefaultMessage(
                        appointment.appointment_date,
                        appointment.appointment_time,
                        language
                      )
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs text-[#2563EB] hover:underline"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset default
                </button>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={`wa-msg-${appointment.id}`}
                  className="text-xs font-semibold text-[#64748B] uppercase tracking-wide block"
                >
                  Editable Message
                </label>
                <Textarea
                  id={`wa-msg-${appointment.id}`}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="text-sm rounded-xl resize-none leading-relaxed"
                />
              </div>

              <div className="flex gap-2 justify-end pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  asChild
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpen(false)}
                  >
                    <MessageCircle className="w-4 h-4" />
                    Open in WhatsApp
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
