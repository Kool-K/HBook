'use client'

import { useEffect, useCallback } from 'react'
import { usePushNotifications } from '@/lib/hooks/use-push-notifications'
import { todayIST } from '@/lib/utils'

export function ReminderSyncAgent() {
  // Wait for push subscription sync to finish before triggering due reminder/schedule sync
  const { ready, refresh } = usePushNotifications()

  const runSync = useCallback(async () => {
    const syncKey = `hbook-rem-sync:${todayIST()}`
    if (sessionStorage.getItem(syncKey)) return
    sessionStorage.setItem(syncKey, '1')

    try {
      await refresh()
      const res = await fetch('/api/reminders/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync' }),
      })
      if (res.ok) {
        const data = await res.json()
        if (data && (data.dueProcessed > 0 || data.scheduleSent)) {
          window.dispatchEvent(new CustomEvent('hbook:notifications-updated'))
        }
      }
    } catch {
      // Retry on next session if failed
      sessionStorage.removeItem(syncKey)
    }
  }, [refresh])

  useEffect(() => {
    if (!ready) return
    runSync()

    // Also sync when installed PWA returns to foreground on a new IST day
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        runSync()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [ready, runSync])

  return null
}
