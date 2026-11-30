'use client'

import { useState, useEffect, useCallback } from 'react'
import { Bell, BellOff, Loader2, Send, Mail, CalendarCheck } from 'lucide-react'
import { usePushNotifications } from '@/lib/hooks/use-push-notifications'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/use-toast'

interface PushSubscriptionManagerProps {
  compact?: boolean
}

interface SyncStatus {
  pushDevices: number
  emailConfigured: boolean
  emailProvider: 'resend' | 'smtp' | null
  registeredEmail: string | null
}

export function PushSubscriptionManager({
  compact = false,
}: PushSubscriptionManagerProps) {
  const { isSupported, isSubscribed, permission, subscribe, unsubscribe, refresh } =
    usePushNotifications()

  const [loading, setLoading] = useState(false)
  const [testing, setTesting] = useState(false)
  const [sendingSchedule, setSendingSchedule] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const [isStandalone, setIsStandalone] = useState(false)
  const [status, setStatus] = useState<SyncStatus | null>(null)

  const loadSyncStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/reminders/sync')
      if (res.ok) {
        setStatus(await res.json())
      }
    } catch {
      // Ignore quietly
    }
  }, [])

  useEffect(() => {
    const ua = navigator.userAgent
    setIsIOS(
      /iPad|iPhone|iPod/.test(ua) &&
        !(window as Window & { MSStream?: unknown }).MSStream
    )
    setIsStandalone(
      window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    )
    if (!compact) {
      loadSyncStatus()
    }
  }, [compact, loadSyncStatus])

  // In compact banner mode on Dashboard, hide if already subscribed or unsupported
  if (compact && (!isSupported || isSubscribed || permission === 'denied')) {
    return null
  }

  if (!isSupported && compact) {
    return null
  }

  if (isIOS && !isStandalone && permission !== 'granted') {
    if (compact) return null
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <p className="font-medium mb-1">Enable push notifications on iPhone / iPad</p>
        <p className="text-xs leading-relaxed">
          iOS requires HBook to be installed first. Tap{' '}
          <strong>Share → Add to Home Screen</strong> in Safari, then open
          HBook from your home screen to enable reminders.
        </p>
      </div>
    )
  }

  const handleEnable = async () => {
    setLoading(true)
    try {
      const ok = await subscribe()
      if (ok) {
        await loadSyncStatus()
        toast({
          variant: 'success',
          title: 'Push notifications enabled',
          description: 'This device is now registered for HBook reminders.',
        })
      }
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Could not enable notifications',
        description:
          err instanceof Error
            ? err.message
            : 'Check browser permissions and try again.',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleDisable = async () => {
    setLoading(true)
    try {
      await unsubscribe()
      await loadSyncStatus()
      toast({
        title: 'Push notifications disabled on this device',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleSendTest = async () => {
    setTesting(true)
    try {
      await refresh()
      const res = await fetch('/api/reminders/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Test failed')
      window.dispatchEvent(new CustomEvent('hbook:notifications-updated'))

      const parts: string[] = [
        `Push sent to ${data.pushSent}/${data.pushDevices} device(s)`,
      ]
      if (Array.isArray(data.pushErrors) && data.pushErrors.length > 0) {
        parts.push(`Push note: ${data.pushErrors[0]}`)
      }
      if (data.emailConfigured) {
        parts.push(data.emailSent ? 'Test email sent' : `Email error: ${data.emailError || 'failed'}`)
      }
      toast({
        variant: data.pushSent > 0 || data.emailSent ? 'success' : 'destructive',
        title: 'Test alert triggered',
        description: parts.join(' · '),
      })
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Test failed',
        description: err instanceof Error ? err.message : 'Please try again',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSendTodaysSchedule = async () => {
    setSendingSchedule(true)
    try {
      const res = await fetch('/api/reminders/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'schedule' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed')
      window.dispatchEvent(new CustomEvent('hbook:notifications-updated'))

      toast({
        variant: data.doctorsNotified > 0 ? 'success' : 'default',
        title:
          data.doctorsNotified > 0
            ? "Today's Schedule sent"
            : 'No appointments today',
        description:
          data.doctorsNotified > 0
            ? `In-app alert created · Push: ${data.pushSent} · Email: ${data.emailsSent}`
            : 'Schedule an appointment for today to send the digest.',
      })
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to send schedule',
        description: err instanceof Error ? err.message : 'Please try again',
      })
    } finally {
      setSendingSchedule(false)
    }
  }

  // Compact banner on Dashboard
  if (compact) {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="text-sm text-[#0F172A]">
            <p className="font-semibold">Get follow-up reminders on this device</p>
            <p className="text-xs text-[#64748B] mt-0.5">
              Receive alerts when follow-up reminders arrive and daily at 7:00 AM IST, even when HBook is closed.
            </p>
          </div>
        </div>
        <button
          onClick={handleEnable}
          disabled={loading}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-50 transition-colors shrink-0"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Bell className="w-3.5 h-3.5" />
          )}
          Enable notifications
        </button>
      </div>
    )
  }

  // Full settings dialog view
  return (
    <div className="space-y-4">
      {!isSupported ? (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <BellOff className="w-4 h-4 shrink-0" />
          <span>Push notifications are not supported in this browser.</span>
        </div>
      ) : permission === 'denied' ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-center gap-2">
          <BellOff className="w-4 h-4 shrink-0" />
          <span>
            Notifications are blocked on this device. Allow notifications for HBook in your browser/phone settings, then reload.
          </span>
        </div>
      ) : isSubscribed ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-green-200 bg-green-50 p-3.5">
          <div className="flex items-center gap-2 text-sm text-green-800">
            <Bell className="w-4 h-4 shrink-0" />
            <div>
              <p className="font-medium">Push enabled on this device</p>
              {status && (
                <p className="text-xs text-green-700">
                  {status.pushDevices} device{status.pushDevices === 1 ? '' : 's'} registered
                </p>
              )}
            </div>
          </div>
          <button
            onClick={handleDisable}
            disabled={loading}
            className="flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-medium disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <BellOff className="w-3 h-3" />}
            Disable
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-[#EFF6FF] p-3.5">
          <div className="text-xs text-[#1E3A8A]">
            <p className="font-semibold">This device isn&apos;t subscribed yet</p>
            <p className="mt-0.5 opacity-80">Tap Enable to receive push alerts here.</p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={handleEnable}
            disabled={loading}
            className="bg-[#2563EB] hover:bg-[#1E3A8A] shrink-0"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />}
            Enable
          </Button>
        </div>
      )}

      {/* Email status card */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs space-y-1">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[#0F172A] flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
            Email Reminders &amp; Daily Schedule
          </span>
          <span
            className={
              status?.emailConfigured
                ? 'text-green-700 font-semibold'
                : 'text-amber-700 font-semibold'
            }
          >
            {status?.emailConfigured
              ? `Active (${status.emailProvider === 'smtp' ? 'SMTP' : 'Resend'})`
              : 'Not configured'}
          </span>
        </div>
        {status?.registeredEmail && (
          <p className="text-[#64748B]">
            Sending to: <strong className="text-[#0F172A]">{status.registeredEmail}</strong>
          </p>
        )}
        {!status?.emailConfigured && (
          <p className="text-[#64748B]">
            Add <code>RESEND_API_KEY</code> or Gmail <code>SMTP_USER</code>/<code>SMTP_PASS</code> in Vercel environment variables to enable email alerts.
          </p>
        )}
      </div>

      {/* Diagnostic & Manual triggers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          disabled={testing}
          onClick={handleSendTest}
          className="h-10 text-xs"
        >
          {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5 text-[#2563EB]" />}
          Send Test Alert
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={sendingSchedule}
          onClick={handleSendTodaysSchedule}
          className="h-10 text-xs"
        >
          {sendingSchedule ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <CalendarCheck className="w-3.5 h-3.5 text-[#2563EB]" />
          )}
          Send Today&apos;s Schedule
        </Button>
      </div>
    </div>
  )
}
