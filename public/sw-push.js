// Web Push handler for HBook
self.addEventListener('push', function (event) {
  if (!event.data) return
  let data = {}
  try {
    data = event.data.json()
  } catch {
    data = { body: event.data.text() }
  }

  const options = {
    body: data.body || 'You have a patient follow-up to review in HBook.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    vibrate: [200, 100, 200],
    renotify: true,
    data: { url: data.url || '/dashboard' },
    tag: data.tag || 'hbook-reminder',
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'HBook Reminder', options)
  )
})

self.addEventListener('notificationclick', function (event) {
  event.notification.close()
  const targetUrl = (event.notification.data && event.notification.data.url) || '/dashboard'

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl)
          return client.focus()
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl)
      }
    })
  )
})
