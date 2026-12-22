import { command, deliver, digest, prefix, response, settings, store } from '../server/push.js'

export function GET() {
  const config = settings()
  return response({ publicKey: config?.vapidDetails.publicKey ?? null })
}

export async function POST(request: Request) {
  const config = settings()
  if (!config) return response({ error: 'unavailable' }, 503)
  if (
    request.headers.get('origin') !== new URL(request.url).origin ||
    !request.headers.get('content-type')?.startsWith('application/json')
  )
    return response({ error: 'origin' }, 403)
  if (Number(request.headers.get('content-length')) > 65536) return response({ error: 'size' }, 413)
  const parsed = command.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return response({ error: 'invalid' }, 400)
  const input = parsed.data
  const key = prefix + digest(input.device)
  try {
    const redis = store(config)
    const ip =
      request.headers.get('x-vercel-forwarded-for') ||
      request.headers.get('x-forwarded-for') ||
      'local'
    const limit = 'saldo:limit:' + digest(ip) + ':' + Math.floor(Date.now() / 60000)
    const count = await redis.incr(limit)
    if (count === 1) await redis.expire(limit, 120)
    if (count > 60) return response({ error: 'rate' }, 429)
    if (input.action === 'disable') {
      await redis.del(key)
    } else if (input.action === 'sync') {
      const { subscription, dates, dailyFrom } = input
      await redis.set(key, { subscription, dates, dailyFrom }, { ex: 400 * 86400 })
    } else {
      const status = await deliver(redis, config, key, new Date().toISOString().slice(0, 10), true)
      if (status !== 'sent')
        return response(
          { error: status },
          status === 'duplicate' ? 429 : status === 'failed' ? 502 : 410,
        )
    }
    return response({ ok: true })
  } catch {
    return response({ error: 'unavailable' }, 503)
  }
}
