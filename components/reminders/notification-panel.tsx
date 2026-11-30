'use client'

import { useState, useEffect, useCallback } from 'react'
import { Bell, BellOff, Check } from 'lucide-react'
import Link from 'next/link'

interface Notification {
  id: string
  appointment_id: string | null
  title: string
  body: string
  read: boolean
  sent_at: string
}

function relativeTime(isoString: string): string {
  const now = Date.now()
  const then = new Date(isoString).getTime()
  const diff = Math.floor((now - then) / 1000)

  if (diff < 60) return 'Just now'
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)} hour${Math.floor(diff / 3600) > 1 ? 's' : ''} ago`
  if (diff < 172800) return 'Yesterday'
  return new Date(isoString).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export function NotificationPanel() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications')
      if (!res.ok) return
      const data = await res.json()
      setNotifications(data.notifications ?? [])
      setUnreadCount(data.unreadCount ?? 0)
    } catch (err) {
      console.error('Failed to fetch notifications:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchNotifications()
    // Poll every 60 seconds and also refresh immediately when new reminders dispatch
    const interval = setInterval(fetchNotifications, 60_000)
    const onUpdated = () => {
      fetchNotifications()
    }
    window.addEventListener('hbook:notifications-updated', onUpdated)
    return () => {
      clearInterval(interval)
      window.removeEventListener('hbook:notifications-updated', onUpdated)
    }
  }, [fetchNotifications])

  const markRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    )
    setUnreadCount((c) => Math.max(0, c - 1))
    await fetch(`/api/notifications/${id}`, { method: 'PATCH' })
  }

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    await fetch('/api/notifications/mark-all-read', { method: 'POST' })
  }

  return (
    <div className="relative">
      {/* Bell trigger */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-full hover:bg-gray-100 transition-colors"
        aria-label="Notifications"
      >
        <Bell className="w-5 h-5 text-gray-600" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-2 h-2 bg-blue-600 rounded-full" />
        )}
      </button>

      {/* Dropdown panel */}
      {open && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
          />

          <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-gray-200 z-20 overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900">Notifications</h3>
              {unreadCount > 0 && (
                <button
                  onClick={markAllRead}
                  className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium"
                >
                  <Check className="w-3 h-3" />
                  Mark all read
                </button>
              )}
            </div>

            {/* Body */}
            <div className="max-h-96 overflow-y-auto divide-y divide-gray-50">
              {loading ? (
                <div className="p-6 text-center text-sm text-gray-400">Loading…</div>
              ) : notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10">
                  <BellOff className="w-8 h-8 text-gray-300" />
                  <p className="text-sm text-gray-400">No notifications yet</p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex gap-3 px-4 py-3 hover:bg-gray-50 transition-colors ${
                      !n.read ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    {/* Unread dot */}
                    <div className="mt-1.5 flex-shrink-0">
                      {!n.read ? (
                        <span className="block w-2 h-2 bg-blue-500 rounded-full" />
                      ) : (
                        <span className="block w-2 h-2 rounded-full" />
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">{n.title}</p>
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{n.body}</p>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-xs text-gray-400">{relativeTime(n.sent_at)}</span>
                        {(n.appointment_id || n.title.startsWith("Today's Schedule")) && (
                          <Link
                            href={
                              n.title.startsWith("Today's Schedule")
                                ? '/dashboard'
                                : `/scheduler?appointment=${n.appointment_id}`
                            }
                            className="text-xs text-blue-600 hover:underline"
                            onClick={() => {
                              if (!n.read) markRead(n.id)
                              setOpen(false)
                            }}
                          >
                            View →
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Mark read button */}
                    {!n.read && (
                      <button
                        onClick={() => markRead(n.id)}
                        className="flex-shrink-0 self-start mt-1 p-1 rounded hover:bg-gray-200 transition-colors"
                        aria-label="Mark as read"
                      >
                        <Check className="w-3 h-3 text-gray-400" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
