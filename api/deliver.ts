import { deliver, prefix, response, settings, store } from '../server/push.js'

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== 'Bearer ' + secret)
    return response({ error: 'unauthorized' }, 401)
  const config = settings()
  if (!config) return response({ error: 'unavailable' }, 503)
  const date = new Date().toISOString().slice(0, 10) // 01:00 UTC and 09:00 Manila share a date.
  const results = { sent: 0, expired: 0, skipped: 0, duplicate: 0, failed: 0, missing: 0 }
  try {
    const redis = store(config)
    let cursor = '0'
    do {
      const [next, keys] = await redis.scan(cursor, { match: prefix + '*', count: 100 })
      cursor = String(next)
      for (let i = 0; i < keys.length; i += 8) {
        const outcomes = await Promise.all(
          keys.slice(i, i + 8).map((key) => deliver(redis, config, key, date)),
        )
        for (const outcome of outcomes) results[outcome]++
      }
    } while (cursor !== '0')
    return response(results, results.failed ? 502 : 200)
  } catch {
    return response({ error: 'unavailable' }, 503)
  }
}
