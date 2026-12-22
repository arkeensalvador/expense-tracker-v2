import { beforeEach, afterEach, it, vi, expect } from 'vitest'
import { GET as cron } from '../api/deliver'
import { GET, POST } from '../api/reminders'

const { records, send } = vi.hoisted(() => ({ records: new Map<string, unknown>(), send: vi.fn() }))
vi.mock('web-push', () => ({ sendNotification: send }))
vi.mock('@upstash/redis', () => ({
  Redis: class {
    async incr() {
      return 1
    }
    async expire() {}
    async get(k: string) {
      return records.get(k)
    }
    async set(k: string, value: unknown, opts: { nx?: boolean }) {
      if (opts.nx && records.has(k)) return null
      records.set(k, value)
      return 'OK'
    }
    async del(k: string) {
      records.delete(k)
    }
    async eval(_: string, [key]: string[]) {
      records.delete(key)
    }
    async scan() {
      return ['0', [...records.keys()].filter((k) => k.startsWith('saldo:v1:device:'))]
    }
  },
}))
const origin = 'https://saldo.test'
const device = '901622ea-2c43-4b61-8aac-60689180a413'
const subscription = {
  endpoint: 'https://web.push.apple.com/example',
  keys: { p256dh: 'A'.repeat(87), auth: 'a'.repeat(22) },
}
const today = new Date().toISOString().slice(0, 10)
const sync = { action: 'sync', device, subscription, dates: [today], dailyFrom: null }
const post = (data: object, host = origin) =>
  POST(
    new Request(origin + '/api/reminders', {
      method: 'POST',
      headers: { origin: host, 'content-type': 'application/json' },
      body: JSON.stringify(data),
    }),
  )
const run = (token = 'secret') =>
  cron(new Request(origin + '/api/deliver', { headers: { authorization: 'Bearer ' + token } }))
beforeEach(() => {
  records.clear()
  send.mockReset().mockResolvedValue({})
  for (const key of ['CRON_SECRET', 'VAPID_PRIVATE_KEY', 'UPSTASH_REDIS_REST_TOKEN'])
    vi.stubEnv(key, 'secret')
  vi.stubEnv('VAPID_PUBLIC_KEY', 'public')
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.test')
  vi.stubEnv('VAPID_SUBJECT', 'mailto:team@saldo.test')
})
afterEach(() => {
  vi.unstubAllEnvs()
})
it('limits registration to push services and allowed fields, keeps secrets server-side', async () => {
  expect(await GET().json()).toEqual({ publicKey: 'public' })
  expect((await post(sync, 'https://other.test')).status).toBe(403)
  expect((await post({ ...sync, amount: 25 })).status).toBe(400)
  expect(
    (
      await post({
        ...sync,
        subscription: { ...subscription, endpoint: 'https://unknown.test/example' },
      })
    ).status,
  ).toBe(400)
  expect((await run('wrong')).status).toBe(401)
  expect(records.size).toBe(0)
  vi.stubEnv('CRON_SECRET', '')
  expect(await GET().json()).toEqual({ publicKey: null })
  expect((await post(sync)).status).toBe(503)
})
it('sends one generic wake-up per device per day and handles tests and opt-out', async () => {
  expect((await post(sync)).ok).toBe(true)
  expect([...records.values()]).toEqual([{ subscription, dates: [today], dailyFrom: null }])
  expect((await run()).ok).toBe(true)
  expect((await (await run()).json()).duplicate).toBe(1)
  expect(send).toHaveBeenCalledTimes(1)
  expect(JSON.parse(send.mock.calls[0][1])).toEqual({ type: 'reminder', date: today })
  expect((await post({ action: 'test', device })).ok).toBe(true)
  expect((await post({ action: 'test', device })).status).toBe(429)
  expect((await post({ action: 'disable', device })).ok).toBe(true)
  expect((await post({ action: 'test', device })).status).toBe(410)
  expect(send).toHaveBeenCalledTimes(2)
})
it('skips empty schedules, releases failed locks and removes expired subscriptions', async () => {
  await post({ ...sync, dates: [] })
  expect((await (await run()).json()).skipped).toBe(1)
  await post({ ...sync, dates: [], dailyFrom: '2020-01-01' })
  send.mockRejectedValueOnce({ statusCode: 503 }).mockRejectedValueOnce({ statusCode: 410 })
  expect((await run()).status).toBe(502)
  expect((await (await run()).json()).expired).toBe(1)
  expect((await post({ action: 'test', device })).status).toBe(410)
})
