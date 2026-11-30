'use client'

import { useState, useEffect, useCallback } from 'react'

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

async function getPushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  // Prefer existing active SW registration at root scope (next-pwa's /sw.js in production)
  const existing = await navigator.serviceWorker.getRegistration('/')
  if (existing) return existing

  // In production, next-pwa generates /sw.js; in local dev fallback to /sw-push.js
  try {
    const res = await fetch('/sw.js', { method: 'HEAD', cache: 'no-store' })
    if (res.ok) {
      return await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    }
  } catch {
    // Fall back to /sw-push.js
  }
  return await navigator.serviceWorker.register('/sw-push.js', { scope: '/' })
}

async function saveSubscriptionToServer(sub: PushSubscription) {
  const subJson = sub.toJSON()
  if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) return false
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: subJson.endpoint,
      keys: subJson.keys,
    }),
  })
  return res.ok
}

export function usePushNotifications() {
  const [isSupported, setIsSupported] = useState(false)
  const [isSubscribed, setIsSubscribed] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission>('default')
  const [subscription, setSubscription] = useState<PushSubscription | null>(null)
  const [ready, setReady] = useState(false)

  const checkStatus = useCallback(async () => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      setIsSupported(false)
      setReady(true)
      return false
    }

    setIsSupported(true)
    const currentPerm = Notification.permission
    setPermission(currentPerm)

    try {
      const registration = await getPushServiceWorkerRegistration()
      await navigator.serviceWorker.ready
      let existing = await registration.pushManager.getSubscription()

      // If browser/PWA permission is already granted, automatically ensure this device is
      // subscribed and persisted in push_subscriptions BEFORE reminder sync runs.
      if (currentPerm === 'granted') {
        const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
        if (!existing && vapidKey) {
          existing = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
          })
        }
        if (existing) {
          const syncKey = `hbook-push-synced:${existing.endpoint.slice(-24)}`
          if (!sessionStorage.getItem(syncKey)) {
            const ok = await saveSubscriptionToServer(existing)
            if (ok) sessionStorage.setItem(syncKey, '1')
          }
        }
      }

      setSubscription(existing)
      setIsSubscribed(Boolean(existing))
      setReady(true)
      return Boolean(existing)
    } catch (err) {
      console.error('Push status check failed:', err)
      setReady(true)
      return false
    }
  }, [])

  useEffect(() => {
    checkStatus()
  }, [checkStatus])

  const subscribe = useCallback(async () => {
    if (!isSupported) return false
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
    if (!vapidKey) {
      throw new Error('VAPID public key is not configured')
    }

    const perm = await Notification.requestPermission()
    setPermission(perm)
    if (perm !== 'granted') return false

    const registration = await getPushServiceWorkerRegistration()
    await navigator.serviceWorker.ready

    let sub = await registration.pushManager.getSubscription()
    if (!sub) {
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      })
    }

    const ok = await saveSubscriptionToServer(sub)
    if (!ok) {
      throw new Error('Failed to save push subscription')
    }

    sessionStorage.setItem(`hbook-push-synced:${sub.endpoint.slice(-24)}`, '1')
    setSubscription(sub)
    setIsSubscribed(true)
    return true
  }, [isSupported])

  const unsubscribe = useCallback(async () => {
    if (!subscription) return
    const endpoint = subscription.endpoint
    try {
      await subscription.unsubscribe()
    } catch (err) {
      console.error('Browser unsubscribe failed:', err)
    }
    await fetch('/api/push/unsubscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    })
    setSubscription(null)
    setIsSubscribed(false)
  }, [subscription])

  return {
    isSupported,
    isSubscribed,
    permission,
    ready,
    subscribe,
    unsubscribe,
    refresh: checkStatus,
  }
}
