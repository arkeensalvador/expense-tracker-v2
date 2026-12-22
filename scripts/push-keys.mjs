import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { generateVAPIDKeys } from 'web-push'

const { publicKey, privateKey } = generateVAPIDKeys()
const lines = [
  'VAPID_PUBLIC_KEY=' + publicKey,
  'VAPID_PRIVATE_KEY=' + privateKey,
  'CRON_SECRET=' + randomBytes(32).toString('hex'),
]
try {
  writeFileSync('.env.push.local', lines.join('\n') + '\n', { flag: 'wx', mode: 0o600 })
  console.log(
    'Push keys saved in .env.push.local. Keep this file private and reuse the keys on redeploys.',
  )
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  console.log('Kept the existing keys in .env.push.local.')
}
