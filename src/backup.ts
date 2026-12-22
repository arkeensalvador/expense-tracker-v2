import { format } from 'date-fns'
import { liveQuery } from 'dexie'
import { day, portable, UserError } from './model'
import { db, backupState, metadata, updateMeta, exclusive } from './db'

export const filename = (now = new Date()) => format(now, 'MM-dd-yyyy') + '_expense-tracker.json'
export const supported = () => typeof window.showDirectoryPicker === 'function'
const access = { mode: 'readwrite' } as const
async function requestAccess(folder: FileSystemDirectoryHandle) {
  try {
    return (await folder.requestPermission(access)) === 'granted'
  } catch {
    throw new UserError('Folder access is unavailable. Choose the folder again or export JSON.')
  }
}
export async function choose(approveFolder: (name: string) => Promise<boolean>) {
  const folder = await window.showDirectoryPicker({ ...access, id: 'saldo' })
  const granted = await requestAccess(folder)
  if (!granted) throw new UserError('Folder access denied. Choose another folder or export JSON.')
  if (!(await approveFolder(folder.name))) return
  await exclusive(() =>
    updateMeta({
      folder,
      enabled: true,
      paused: false,
      pending: true,
      last: undefined,
      filename: undefined,
      error: undefined,
      status: 'Backup Enabled',
    }),
  )
  await backupNow()
}
export async function toggle(enabled: boolean) {
  const { folder } = await metadata()
  if (enabled && (!folder || !supported())) return
  const granted = !enabled || (await requestAccess(folder!))
  await exclusive(() =>
    updateMeta({
      enabled: enabled && granted,
      paused: false,
      error: undefined,
      status: enabled ? (granted ? 'Backup Enabled' : 'Permission Required') : 'Backup Disabled',
    }),
  )
  if (enabled && granted) await backupNow()
}

export async function writeFile(folder: FileSystemDirectoryHandle, name: string, json: string) {
  const file = await folder.getFileHandle(name, { create: true })
  const stream = await file.createWritable()
  try {
    await stream.write(json)
    await stream.close()
  } catch (e) {
    await stream.abort().catch(() => {})
    throw e
  }
}
type Adapter = { now: () => Date; directory?: FileSystemDirectoryHandle }
export const browserClock = { now: () => new Date() }
export function backupNow(manual = true, adapter: Adapter = browserClock) {
  return exclusive(async () => {
    const m = await metadata()
    const folder = adapter.directory ?? m.folder
    if (!folder || m.paused || (!manual && !m.enabled)) return
    if (!manual && !m.pending && m.filename === filename(adapter.now())) return
    try {
      if ((await folder.queryPermission(access)) !== 'granted') {
        await updateMeta({
          status: 'Permission Required',
          pending: true,
          error: 'Allow folder access to write backups.',
        })
        return
      }
      await updateMeta({ status: 'Backup in Progress', error: undefined, pending: true })
      const { data, meta } = await backupState()
      const now = adapter.now()
      const name = filename(now)
      await writeFile(folder, name, JSON.stringify(portable(data, now)))
      await db.transaction('rw', db.backupMetadata, async () => {
        const { revision } = await metadata()
        const pending = revision !== meta.revision || name !== filename(adapter.now())
        await updateMeta({
          status: 'Backup Successful',
          last: adapter.now().toISOString(),
          filename: name,
          pending,
          error: undefined,
        })
      })
    } catch (e) {
      const denied = e instanceof Error && e.name === 'NotAllowedError'
      await updateMeta({
        status: denied ? 'Permission Required' : 'Backup Failed',
        pending: true,
        error: denied
          ? 'Allow folder access to write backups.'
          : 'Could not write the file. Check free space and folder access, then retry.',
      })
    }
  })
}

export class Scheduler {
  private timer?: ReturnType<typeof setTimeout>
  private today: string
  constructor(
    private adapter: Adapter = browserClock,
    private onError: () => void = () => {},
  ) {
    this.today = day(adapter.now())
  }
  schedule() {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      void backupNow(false, this.adapter).catch(this.onError)
    }, 2000)
  }
  check() {
    const current = day(this.adapter.now())
    if (current !== this.today) {
      this.today = current
      this.schedule()
    }
  }
  stop() {
    clearTimeout(this.timer)
  }
}
export function monitor(onError: () => void) {
  const scheduler = new Scheduler(browserClock, onError)
  let rev = -1
  const subscription = liveQuery(metadata).subscribe({
    next(m) {
      if (m.enabled && !m.paused && supported() && rev !== m.revision) {
        rev = m.revision
        scheduler.schedule()
      }
    },
    error: onError,
  })
  const resume = () => {
    scheduler.check()
    void exclusive(async () => {
      const m = await metadata()
      if (m.status === 'Backup in Progress')
        await updateMeta({
          status: 'Backup Failed',
          pending: true,
          error: 'The last write was interrupted. Retry the backup.',
        })
      if (!m.enabled || !m.folder || !supported() || m.paused) return
      if ((await m.folder.queryPermission(access)) !== 'granted')
        await updateMeta({ status: 'Permission Required' })
      else if (m.pending || m.filename !== filename() || m.status === 'Backup in Progress')
        scheduler.schedule()
      else if (m.status === 'Permission Required')
        await updateMeta({ status: 'Backup Enabled', error: undefined })
    }).catch(onError)
  }
  const timer = setInterval(() => scheduler.check(), 1000)
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pageshow', resume)
  resume()
  return () => {
    subscription.unsubscribe()
    clearInterval(timer)
    scheduler.stop()
    document.removeEventListener('visibilitychange', resume)
    window.removeEventListener('pageshow', resume)
  }
}
export function download(name: string, content: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
