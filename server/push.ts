import { Redis } from '@upstash/redis'
import { createHash } from 'node:crypto'
import { sendNotification } from 'web-push'
import { z } from 'zod'

const subscription = z.strictObject({
  endpoint: z
    .url()
    .max(4096)
    .refine((value) => {
      const url = URL.parse(value)
      if (!url || url.protocol !== 'https:' || url.port || url.username || url.password || url.hash)
        return false
      const host = url.hostname
      return (
        host === 'fcm.googleapis.com' ||
        host.endsWith('.push.apple.com') ||
        host === 'updates.push.services.mozilla.com' ||
        host.endsWith('.notify.windows.com')
      )
    }),
  keys: z.strictObject({
    auth: z.string().regex(/^[\w-]{22}$/),
    p256dh: z.string().regex(/^[\w-]{87}$/),
  }),
})

const record = z.strictObject({
  subscription,
  dates: z.array(z.iso.date()).max(4096),
  dailyFrom: z.iso.date().nullable(),
})
export type Device = z.infer<typeof record>
const device = z.uuid()
export const command = z.discriminatedUnion('action', [
  record.extend({ action: z.literal('sync'), device }),
  z.strictObject({ action: z.literal('disable'), device }),
  z.strictObject({ action: z.literal('test'), device }),
])

export function settings() {
  const env = process.env
  const subject =
    env.VAPID_SUBJECT ||
    (env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL)
  const publicKey = env.VAPID_PUBLIC_KEY
  const privateKey = env.VAPID_PRIVATE_KEY
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN
  if (!url || !token || !subject || !publicKey || !privateKey || !env.CRON_SECRET) return null
  return { url, token, vapidDetails: { subject, publicKey, privateKey } }
}
export type Config = NonNullable<ReturnType<typeof settings>>
export function store(config: Config) {
  return new Redis({ url: config.url, token: config.token })
}
export function response(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
export const prefix = 'saldo:v1:device:'
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')

export async function deliver(
  redis: Redis,
  config: Config,
  key: string,
  date: string,
  test = false,
) {
  const data = await redis.get<Device>(key)
  if (!data) return 'missing'
  if (!test && !data.dates.includes(date) && !(data.dailyFrom && data.dailyFrom <= date))
    return 'skipped'
  const lock = test ? 'test:' + key : 'sent:' + date + ':' + key
  if (!(await redis.set(lock, '1', { nx: true, ex: test ? 30 : 172800 }))) return 'duplicate'
  try {
    await sendNotification(
      data.subscription,
      JSON.stringify({ type: test ? 'test' : 'reminder', date }),
      {
        TTL: test ? 120 : 21600,
        timeout: 6000,
        vapidDetails: config.vapidDetails,
      },
    )
    return 'sent'
  } catch (error) {
    const code = (error as { statusCode?: number }).statusCode
    if (code === 404 || code === 410) {
      // A device may have renewed its endpoint during delivery.
      await redis.eval(
        "local r=redis.call('GET',KEYS[1]); if r and cjson.decode(r).subscription.endpoint == ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",
        [key],
        [data.subscription.endpoint],
      )
      return 'expired'
    }
    await redis.del(lock)
    return 'failed'
  }
}
