/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { db, snapshot } from './db'
import { generic, manilaDay, outstanding, reminderText } from './reminders'

declare const self: ServiceWorkerGlobalScope
void self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/^\/api\//] }),
)

async function localMessage(date: string) {
  if (date !== manilaDay()) return generic
  const prefs = await db.notifications.get('device')
  if (!prefs?.device) return generic
  return reminderText(outstanding(await snapshot(), prefs), prefs, date)
}

async function display(event: PushEvent) {
  let body = generic
  let test = false
  try {
    const payload = event.data?.json()
    test = payload?.type === 'test'
    if (test) body = 'Notifications are working on this device.'
    else {
      // Always show a notification promptly, even if IndexedDB is blocked by an upgrade.
      body = await Promise.race([
        localMessage(payload?.date),
        new Promise<string>((resolve) => setTimeout(() => resolve(generic), 2500)),
      ])
    }
  } catch {
    // iOS requires a visible notification even if storage is temporarily unavailable.
  }
  await self.registration.showNotification(test ? 'Saldo test' : 'Saldo payment reminder', {
    body,
    icon: '/logo/icon-192.png',
    tag: test ? 'saldo-test' : 'saldo-payments',
  })
}
self.addEventListener('push', (event) => event.waitUntil(display(event)))
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window' })
      const app = windows.find((client) => new URL(client.url).pathname === '/')
      if (app) {
        app.postMessage({ type: 'open-bills' })
        if (!app.focused) await app.focus().catch(() => undefined)
      } else await self.clients.openWindow('/?view=bills')
    })(),
  )
})
