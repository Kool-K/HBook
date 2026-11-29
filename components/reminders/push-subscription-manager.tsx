'use client'

import { useState, useEffect } from 'react'
import { Bell, BellOff, Loader2 } from 'lucide-react'
import { usePushNotifications } from '@/lib/hooks/use-push-notifications'
import { toast } from '@/components/ui/use-toast'

interface PushSubscriptionManagerProps {
  compact?: boolean
}

export function PushSubscriptionManager({
  compact = false,
}: PushSubscriptionManagerProps) {
  const { isSupported, isSubscribed, permission, subscribe, unsubscribe } =
    usePushNotifications()

  const [loading, setLoading] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const [isStandalone, setIsStandalone] = useState(false)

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
  }, [])

  // In compact banner mode on Dashboard, hide if already subscribed or unsupported
  if (compact && (!isSupported || isSubscribed || permission === 'denied')) {
    return null
  }

  if (!isSupported) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <BellOff className="w-4 h-4 shrink-0" />
        <span>Push notifications are not supported in this browser.</span>
      </div>
    )
  }

  if (isIOS && !isStandalone && permission !== 'granted') {
    if (compact) return null
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <p className="font-medium mb-1">Enable push notifications on iOS</p>
        <p className="text-xs leading-relaxed">
          iOS requires HBook to be installed as an app first. Tap{' '}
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
        toast({
          variant: 'success',
          title: 'Push notifications enabled',
          description: 'You will receive privacy-safe reminders when follow-ups are due.',
        })
      }
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Could not enable notifications',
        description:
          err instanceof Error
            ? err.message
            : 'Check VAPID configuration or browser permissions.',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleDisable = async () => {
    setLoading(true)
    try {
      await unsubscribe()
      toast({
        title: 'Push notifications disabled',
      })
    } finally {
      setLoading(false)
    }
  }

  if (permission === 'denied') {
    return (
      <div className="flex items-center gap-2 text-sm text-red-600">
        <BellOff className="w-4 h-4 shrink-0" />
        <span>
          Notifications are blocked. Please allow them in your browser settings.
        </span>
      </div>
    )
  }

  if (isSubscribed) {
    return (
      <div className="flex items-center justify-between gap-4 rounded-xl border border-green-200 bg-green-50 p-4">
        <div className="flex items-center gap-2 text-sm text-green-800">
          <Bell className="w-4 h-4 shrink-0" />
          <span className="font-medium">Push notifications enabled</span>
        </div>
        <button
          onClick={handleDisable}
          disabled={loading}
          className="flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-medium disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <BellOff className="w-3 h-3" />
          )}
          Disable
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
          <Bell className="w-4 h-4" />
        </div>
        <div className="text-sm text-[#0F172A]">
          <p className="font-semibold">Get follow-up reminders</p>
          <p className="text-xs text-[#64748B] mt-0.5">
            Receive lock-screen-safe alerts 5 or 7 days before patient visits, even when HBook is closed.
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
