'use client'

import { useEffect } from 'react'
import { usePushNotifications } from '@/lib/hooks/use-push-notifications'

export function ReminderSyncAgent() {
  // Automatically keeps push subscription synced if user granted notification permissions
  usePushNotifications()

  useEffect(() => {
    const syncKey = `hbook-rem-sync:${new Date().toISOString().slice(0, 13)}`
    if (sessionStorage.getItem(syncKey)) return
    sessionStorage.setItem(syncKey, '1')

    fetch('/api/reminders/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync' }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && (data.dueProcessed > 0 || data.scheduleSent)) {
          window.dispatchEvent(new CustomEvent('hbook:notifications-updated'))
        }
      })
      .catch(() => {})
  }, [])

  return null
}
