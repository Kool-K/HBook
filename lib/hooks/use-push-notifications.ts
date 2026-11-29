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

export function usePushNotifications() {
  const [isSupported, setIsSupported] = useState(false)
  const [isSubscribed, setIsSubscribed] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission>('default')
  const [subscription, setSubscription] = useState<PushSubscription | null>(null)

  const checkStatus = useCallback(async () => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
    ) {
      setIsSupported(false)
      return
    }

    setIsSupported(true)
    setPermission(Notification.permission)

    try {
      // Ensure push service worker is registered (works in both dev and prod)
      let registration = await navigator.serviceWorker.getRegistration()
      if (!registration) {
        registration = await navigator.serviceWorker.register('/sw-push.js')
      }
      const existing = await registration.pushManager.getSubscription()
      setSubscription(existing)
      setIsSubscribed(Boolean(existing))
    } catch (err) {
      console.error('Push status check failed:', err)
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

    let registration = await navigator.serviceWorker.getRegistration()
    if (!registration) {
      registration = await navigator.serviceWorker.register('/sw-push.js')
    }
    await navigator.serviceWorker.ready

    const sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
    })

    const subJson = sub.toJSON()
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: subJson.keys,
      }),
    })

    if (!res.ok) {
      throw new Error('Failed to save push subscription')
    }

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
    subscribe,
    unsubscribe,
    refresh: checkStatus,
  }
}
