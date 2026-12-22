import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { calendar, defaults, outstanding, type ReminderPreferences } from './reminders'
import { message, UserError, uuid, type Data } from './model'
import { notify } from './Feedback'

export function supportIssue() {
  const iOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (
    iOS &&
    !matchMedia('(display-mode: standalone)').matches &&
    !(navigator as Navigator & { standalone?: boolean }).standalone
  )
    return 'On iOS 16.4 or later, open Saldo in Safari, choose Share → Add to Home Screen, then open the installed app.'
  if (!window.isSecureContext) return 'Open Saldo over HTTPS to enable notifications.'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return 'This browser does not support Web Push. Upcoming bills still works in Saldo.'
  if (Notification.permission === 'denied')
    return 'Allow notifications for Saldo in your device or browser settings, then return here.'
  return ''
}

const unavailable = 'Notification service unavailable. Check your connection and the Vercel setup.'
async function request(body?: object) {
  if (!navigator.onLine) throw new UserError('Connect to the internet to update reminders.')
  const result = await fetch('/api/reminders', {
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  }).catch(() => null)
  if (result?.status === 429) throw new UserError('Wait a minute before trying again.')
  if (result?.status === 410)
    throw new UserError('This subscription expired. Turn notifications off and enable them again.')
  if (!result?.ok || !result.headers.get('content-type')?.includes('application/json'))
    throw new UserError(unavailable)
  const data = await result.json()
  if (body && !data.ok) throw new UserError(unavailable)
  return data
}

export async function preparePush() {
  const config = await request()
  if (!config.publicKey)
    throw new UserError('Set up Web Push on Vercel to enable phone notifications.')
  // Settings can open before the first registration even starts. Wait here so the
  // later tap can call subscribe directly, while iOS still has the user gesture.
  let timer: number | undefined
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => {
        reject(new UserError('Saldo is still installing. Check your connection and tap Retry.'))
      }, 30000)
    }),
  ]).finally(() => window.clearTimeout(timer))
  const key = config.publicKey.replace(/-/g, '+').replace(/_/g, '/')
  return { registration, key: Uint8Array.from(atob(key), (c) => c.charCodeAt(0)) }
}

function sendCalendar(device: string, subscription: PushSubscription, schedule: string) {
  const { endpoint, keys } = subscription.toJSON()
  return request({
    action: 'sync',
    device,
    subscription: { endpoint, keys },
    ...JSON.parse(schedule),
  })
}

// Serialize calendar changes, tests and unsubscribe so an older save cannot undo a newer change.
let tail = Promise.resolve()
function enqueue(job: () => Promise<void>) {
  const task = tail.then(job)
  tail = task.catch(() => {})
  return task
}

export function useReminders(data: Data) {
  const prefs =
    useLiveQuery(async () => (await db.notifications.get('device')) ?? defaults) ?? defaults
  const schedule = useMemo(
    () => JSON.stringify(calendar(outstanding(data, prefs), prefs)),
    [data, prefs],
  )
  const last = useRef('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const retry = useCallback(() => {
    last.current = ''
    setRefresh((n) => n + 1)
  }, [])

  useEffect(() => {
    const resume = () => {
      if (!document.hidden) retry()
    }
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [retry])

  const device = prefs.device
  useEffect(() => {
    if (!device || last.current === device + schedule) return
    last.current = ''
    let active = true
    setSyncing(true)
    void enqueue(async () => {
      if (!active || (await db.notifications.get('device'))?.device !== device) return
      const issue = supportIssue()
      if (issue) throw new UserError(issue)
      const registration = await navigator.serviceWorker.getRegistration()
      const sub = await registration?.pushManager.getSubscription()
      if (!sub)
        throw new UserError(
          'This subscription is missing. Turn notifications off and enable them again.',
        )
      await sendCalendar(device, sub, schedule)
      if (active) {
        last.current = device + schedule
        setError('')
      }
    })
      .catch((err) => {
        if (active) setError(message(err))
      })
      .finally(() => {
        if (active) setSyncing(false)
      })
    return () => {
      active = false
    }
  }, [device, schedule, refresh])

  async function perform(job: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await job()
    } catch (err) {
      setError(
        err instanceof UserError
          ? err.message
          : supportIssue() || 'Could not update notifications. Check your connection and retry.',
      )
    } finally {
      setBusy(false)
    }
  }

  function change(patch: Partial<Omit<ReminderPreferences, 'id' | 'device'>>) {
    return db
      .transaction('rw', db.notifications, async () => {
        const current = (await db.notifications.get('device')) ?? defaults
        await db.notifications.put({ ...current, ...patch })
      })
      .catch((e) => notify.error(message(e)))
  }

  function enable({ registration, key }: Awaited<ReturnType<typeof preparePush>>) {
    return perform(async () => {
      // iOS requires subscribe to run directly within the button gesture.
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      })
      const id = uuid()
      try {
        await sendCalendar(id, sub, schedule)
        last.current = id + schedule
        await db.transaction('rw', db.notifications, async () => {
          const current = (await db.notifications.get('device')) ?? prefs
          await db.notifications.put({ ...current, device: id })
        })
      } catch (err) {
        await sub.unsubscribe().catch(() => false)
        throw err
      }
      notify.success('Payment reminders enabled')
    })
  }
  function disable() {
    if (!device) return
    return perform(() =>
      enqueue(async () => {
        await request({ action: 'disable', device })
        await db.notifications.update('device', { device: undefined })
        last.current = ''
        setSyncing(false)
        const registration = await navigator.serviceWorker?.getRegistration()
        const sub = await registration?.pushManager.getSubscription()
        await sub?.unsubscribe().catch(() => false)
        notify.success('Payment reminders turned off')
      }),
    )
  }
  function test() {
    if (!device) return
    return perform(() =>
      enqueue(async () => {
        await request({ action: 'test', device })
        notify.success('Test sent. Check your notifications.')
      }),
    )
  }
  return { prefs, change, enable, disable, test, error, busy, syncing, retry, refresh }
}
export type Reminders = ReturnType<typeof useReminders>
