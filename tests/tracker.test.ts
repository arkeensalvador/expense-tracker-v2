import 'fake-indexeddb/auto'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import {
  db,
  setup,
  reassignCategory,
  metadata,
  updateMeta,
  snapshot,
  saveTransaction,
  setAccountArchived,
  deleteAccount,
  remove,
  save,
  restore,
  mergeData,
  DuplicateError,
  exclusive,
} from '../src/db'
import {
  initialData,
  portable,
  uuid,
  parseBackup,
  day,
  localTime,
  type Entry,
  type Bill,
} from '../src/model'
import { flow, balances, utilization, amount, byPeriod, within } from '../src/finance'
import { Scheduler, backupNow, filename } from '../src/backup'
import { csv, excel } from '../src/export'

const initial = initialData()
const [cash, wallet] = initial.accounts
const food = initial.categories[0].id
const salary = initial.categories[12].id
const morning = new Date(2026, 11, 22, 9)
const stamp = morning.toISOString()
function entry(patch: Partial<Entry> = {}): Entry {
  return {
    id: uuid(),
    amount: 1025,
    type: 'expense',
    categoryId: food,
    accountId: cash.id,
    toId: null,
    date: localTime(morning),
    description: 'Lunch',
    tags: ['work'],
    method: 'Cash',
    createdAt: stamp,
    updatedAt: stamp,
    receipt: null,
    ...patch,
  }
}
function fixture() {
  const files = new Map<string, string>()
  const io = {
    now: morning,
    permission: 'granted',
    fail: false,
    writes: 0,
    active: 0,
    maximum: 0,
    onClose: async () => {},
  }
  const directory = {
    queryPermission: async () => io.permission,
    getFileHandle: async (name: string, options: { create: boolean }) => {
      expect(options.create).toBe(true)
      return {
        createWritable: async () => {
          let payload = ''
          io.active++
          io.maximum = Math.max(io.maximum, io.active)
          return {
            write: async (text: string) => {
              payload = text
            },
            close: async () => {
              await io.onClose()
              if (io.fail) throw Error('write failed')
              files.set(name, payload)
              io.writes++
              io.active--
            },
            abort: async () => {
              io.active--
            },
          }
        },
      }
    },
  } as unknown as FileSystemDirectoryHandle
  return { io, files, adapter: { directory, now: () => io.now } }
}
beforeEach(async () => {
  await db.delete()
  await db.open()
  await setup()
  await updateMeta({ enabled: true })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('archives the latest account without overwriting edits or restoring a deleted wallet', async () => {
  const updated = { ...wallet, opening: 4000 }
  await save('accounts', updated)
  await setAccountArchived(wallet.id, true)
  expect(await db.accounts.get(wallet.id)).toEqual({ ...updated, archived: true })
  await setAccountArchived(wallet.id, false)
  expect(await db.accounts.get(wallet.id)).toEqual(updated)
  await deleteAccount(updated, false, 'delete')
  await expect(setAccountArchived(wallet.id, true)).rejects.toThrow('no longer exists')
  expect(await db.accounts.get(wallet.id)).toBeUndefined()
})

it('requires exact confirmation and keeps a deleted starter wallet deleted after setup', async () => {
  const archived = { ...wallet, archived: true, opening: 3500 }
  await save('accounts', archived)
  await updateMeta({ pending: false })
  for (const word of ['', 'Delete', 'DELETE', ' delete', 'delete ', 'delet']) {
    await expect(deleteAccount(archived, false, word)).rejects.toThrow('confirm')
  }
  expect((await metadata()).pending).toBe(false)
  expect(await db.accounts.get(archived.id)).toEqual(archived)
  await deleteAccount(archived, false, 'delete')
  expect((await metadata()).pending).toBe(true)
  await setup()
  expect(await db.accounts.get(archived.id)).toBeUndefined()
  expect(await db.accounts.get(cash.id)).toEqual(cash)
})

it('checks account changes, both sides of transfers and bill links at deletion time', async () => {
  await save('accounts', { ...wallet, name: 'Updated' })
  await expect(deleteAccount(wallet, false, 'delete')).rejects.toThrow('changed')
  await save('accounts', wallet)
  const transfer = entry({ type: 'transfer', toId: wallet.id, categoryId: null })
  await saveTransaction(transfer)
  for (const account of [cash, wallet]) {
    await expect(deleteAccount(account, false, 'delete')).rejects.toThrow('in use')
  }
  expect(await db.transactions.get(transfer.id)).toEqual(transfer)
  await remove('transactions', [transfer.id], 'delete')
  await save('recurringTransactions', {
    id: uuid(),
    name: 'Rent',
    date: '2026-01-31',
    interval: 'monthly',
    anchor: 31,
    amount: 900,
    accountId: cash.id,
    categoryId: food,
  })
  await expect(deleteAccount(cash, false, 'delete')).rejects.toThrow('in use')
  expect(await db.accounts.get(cash.id)).toEqual(cash)
})

it('rejects unconfirmed deletions without changing records or the backup revision', async () => {
  const purchase = entry({ receipt: 'data:image/png;base64,AA==' })
  const second = entry({ amount: 2400 })
  await saveTransaction(purchase)
  await saveTransaction(second)
  const before = await snapshot()
  const { revision } = await metadata()
  await expect(remove('transactions', [purchase.id, second.id], 'Delete')).rejects.toThrow(
    'confirm',
  )
  await expect(reassignCategory(food, initial.categories[1].id, 'delete ')).rejects.toThrow(
    'confirm',
  )
  await expect(saveTransaction({ ...purchase, receipt: null })).rejects.toThrow('confirm')
  await expect(restore(portable(initial), 'replace', revision)).rejects.toThrow('confirm')
  expect(await snapshot()).toEqual(before)
  expect((await metadata()).revision).toBe(revision)
  await remove('transactions', [purchase.id, second.id], 'delete')
  expect((await snapshot()).transactions).toHaveLength(0)
})

it('creates, edits and deletes transactions and survives a close and reopen', async () => {
  const t = entry()
  await saveTransaction(t)
  db.close()
  await db.open()
  expect((await snapshot()).transactions).toEqual([t])
  await saveTransaction({ ...t, description: 'new', amount: 501 })
  expect((await db.transactions.get(t.id))?.amount).toBe(501)
  await remove('transactions', [t.id], 'delete')
  expect(await db.transactions.count()).toBe(0)
  expect((await metadata()).revision).toBe(3)
})
it('rejects a duplicate unless confirmed and blocks deletion of referenced categories', async () => {
  const t = entry()
  await saveTransaction(t)
  await expect(saveTransaction(entry())).rejects.toBeInstanceOf(DuplicateError)
  await saveTransaction(entry(), true)
  await expect(remove('categories', [food], 'delete')).rejects.toThrow('Reassign')
  expect(await db.categories.get(food)).toBeTruthy()
  expect(await db.transactions.count()).toBe(2)
})
it('reassigns references atomically and refuses colliding monthly limits', async () => {
  const target = initial.categories[1].id
  const t = entry()
  await saveTransaction(t)
  const first = { id: uuid(), month: '2026-12', limit: 2000, categoryId: food }
  const second = { ...first, id: uuid(), categoryId: target }
  await save('budgets', first)
  await save('budgets', second)
  await expect(reassignCategory(food, target, 'delete')).rejects.toThrow('one budget')
  expect((await db.transactions.get(t.id))?.categoryId).toBe(food)
  await remove('budgets', [second.id], 'delete')
  await reassignCategory(food, target, 'delete')
  expect((await db.transactions.get(t.id))?.categoryId).toBe(target)
  expect((await db.budgets.get(first.id))?.categoryId).toBe(target)
  expect(await db.categories.get(food)).toBeUndefined()
})
it('uses integer centavos and applies both sides of transfers exactly once', () => {
  const rows = [
    entry({ type: 'income', categoryId: salary, amount: amount('100') }),
    entry(),
    entry({ type: 'transfer', categoryId: null, toId: wallet.id, amount: amount('20.90') }),
  ]
  expect(flow(rows)).toEqual({ income: 10000, expense: 1025, net: 8975 })
  expect(balances([{ ...cash, opening: 3000 }, wallet], rows).map((a) => a.balance)).toEqual([
    9885, 2090,
  ])
  expect(amount('0.07')).toBe(7)
  expect(() => amount('1.005')).toThrow()
})
it('scopes limits to the month and category and warns at each threshold', () => {
  const b = { id: uuid(), categoryId: food, month: '2026-12', limit: 1000 }
  for (const [spent, warning] of [
    [499, ''],
    [500, 'Half used'],
    [800, 'Near limit'],
    [1000, 'Limit reached'],
    [1234, 'Limit reached'],
  ] as const) {
    const rows = [
      entry({ amount: spent }),
      entry({ categoryId: initial.categories[1].id }),
      entry({ date: '2027-01-01T12:00' }),
    ]
    expect(utilization(b, rows)).toMatchObject({ spent, remaining: 1000 - spent, warning })
    expect(utilization({ ...b, categoryId: null }, rows).spent).toBe(spent + 1025)
  }
})
it('groups expenses by local period, excluding transfers and keeping inclusive boundaries', () => {
  const t = entry()
  const rows = [t, entry({ date: '2026-12-23T23:59' }), entry({ date: '2027-01-01T00:00' })]
  expect(within(rows, { from: '2026-12-22', to: '2026-12-23' })).toHaveLength(2)
  expect(byPeriod(rows, 'Weekly').get('2026-12-21')?.expense).toBe(2050)
  expect(byPeriod(rows, 'Monthly').get('2027-01')?.expense).toBe(1025)
  expect(byPeriod(rows, 'Yearly').size).toBe(2)
})
it('records a bill and advances its monthly anchor atomically', async () => {
  const bill: Bill = {
    id: uuid(),
    amount: 900,
    date: '2026-01-31',
    name: 'Rent',
    interval: 'monthly',
    accountId: cash.id,
    categoryId: food,
    anchor: 31,
  }
  await save('recurringTransactions', bill)
  await saveTransaction(entry(), false, bill)
  const feb = (await db.recurringTransactions.get(bill.id))!
  expect(feb.date).toBe('2026-02-28')
  await expect(saveTransaction(entry(), true, bill)).rejects.toThrow('changed')
  await saveTransaction(entry(), true, feb)
  expect((await db.recurringTransactions.get(bill.id))?.date).toBe('2026-03-31')
  expect(await db.transactions.count()).toBe(2)
})
it('validates syntax, schema, dates, IDs, amounts and relationships before restore', () => {
  const t = entry()
  const good = portable({ ...initial, transactions: [t] })
  expect(() => parseBackup('{')).toThrow()
  for (const broken of [
    { application: 'other' },
    { schemaVersion: 3 },
    { currency: 'USD' },
    { data: {} },
    { data: { ...initial, transactions: [t, t] } },
  ]) {
    expect(() => parseBackup(JSON.stringify({ ...good, ...broken }))).toThrow()
  }
  for (const patch of [
    { id: 'oops' },
    { date: '2026-02-31T10:00' },
    { categoryId: salary },
    { accountId: uuid() },
    { amount: 1.5 },
    { type: 'transfer', toId: cash.id, categoryId: null },
    { receipt: 'javascript:alert(1)' },
  ]) {
    expect(() =>
      parseBackup(
        JSON.stringify(portable({ ...initial, transactions: [{ ...t, ...patch } as Entry] })),
      ),
    ).toThrow()
  }
})
it('round trips receipts, settings, goals, recurring bills, budgets and financial data without handles', async () => {
  await saveTransaction(entry({ receipt: 'data:image/png;base64,YWJj' }))
  await save('settings', { id: 'preferences', theme: 'dark' })
  await save('budgets', { id: uuid(), categoryId: null, limit: 5000, month: '2026-12' })
  await save('savingsGoals', {
    id: uuid(),
    name: 'Travel',
    target: 100000,
    date: '2027-01-01',
    entries: [{ date: '2026-12-22', amount: 500 }],
  })
  await save('recurringTransactions', {
    id: uuid(),
    date: '2026-12-22',
    amount: 1025,
    categoryId: food,
    accountId: cash.id,
    interval: 'weekly',
    anchor: 22,
    name: 'Food',
  })
  const data = await snapshot()
  const json = JSON.stringify(portable(data))
  expect(json).not.toContain('backupMetadata')
  expect(parseBackup(json).data).toEqual(data)
})
it('merges by UUID, preserving local conflicts and blocking stale previews', async () => {
  const t = entry(),
    next = entry({ amount: 300 })
  await saveTransaction(t)
  const incoming = { ...initial, transactions: [{ ...t, amount: 2 }, next] }
  const rev = (await metadata()).revision
  expect(mergeData(await snapshot(), incoming)).toMatchObject({ added: 1, conflicts: 1 })
  await restore(portable(incoming), 'merge', rev)
  expect(await db.transactions.count()).toBe(2)
  expect((await db.transactions.get(t.id))?.amount).toBe(1025)
  await expect(restore(portable(initial), 'replace', rev, 'delete')).rejects.toThrow('changed')
})
it('rolls back records and safety snapshot on failure partway through replace', async () => {
  await saveTransaction(entry())
  const before = await snapshot()
  const rev = (await metadata()).revision
  const fail = () => {
    throw Error('simulated write failure')
  }
  db.accounts.hook('creating', fail)
  try {
    await expect(restore(portable(initial), 'replace', rev, 'delete')).rejects.toThrow('simulated')
  } finally {
    db.accounts.hook('creating').unsubscribe(fail)
  }
  expect(await snapshot()).toEqual(before)
  expect((await metadata()).revision).toBe(rev)
  expect(await db.snapshots.count()).toBe(0)
})
it('reuses December 22, preserves it December 23 and restores it without triggering overwrite', async () => {
  const { io, files, adapter } = fixture()
  const first = '12-22-2026_expense-tracker.json',
    second = '12-23-2026_expense-tracker.json'
  await saveTransaction(entry())
  await backupNow(false, adapter)
  expect(parseBackup(files.get(first)!).data.transactions).toHaveLength(1)
  io.now = new Date(2026, 11, 22, 14)
  await saveTransaction(entry({ date: localTime(io.now) }))
  await backupNow(false, adapter)
  expect([...files.keys()]).toEqual([first])
  const content = files.get(first)!
  const earlier = parseBackup(content)
  expect(earlier.data.transactions).toHaveLength(2)
  io.now = new Date(2026, 11, 23, 8)
  await saveTransaction(entry({ date: localTime(io.now) }))
  await backupNow(false, adapter)
  expect([...files.keys()]).toEqual([first, second])
  expect(files.get(first)).toBe(content)
  const latest = files.get(second)
  expect(parseBackup(latest!).data.transactions).toHaveLength(3)
  await restore(earlier, 'replace', (await metadata()).revision, 'delete')
  expect(await snapshot()).toEqual(earlier.data)
  expect((await db.snapshots.get('safety'))!.content.data.transactions).toHaveLength(3)
  expect(await metadata()).toMatchObject({ paused: true, pending: true })
  await backupNow(false, adapter)
  expect(files.get(second)).toBe(latest)
  expect(io.writes).toBe(3)
})
it('retains records, pending flag and last success on close or permission failure', async () => {
  const { io, files, adapter } = fixture()
  await backupNow(true, adapter)
  const original = files.get(filename(morning))
  await saveTransaction(entry())
  io.permission = 'prompt'
  await backupNow(false, adapter)
  expect(await metadata()).toMatchObject({ status: 'Permission Required', pending: true })
  io.permission = 'granted'
  io.fail = true
  await backupNow(false, adapter)
  expect(await metadata()).toMatchObject({ status: 'Backup Failed', pending: true, last: stamp })
  expect(files.get(filename(morning))).toBe(original)
  expect(await db.transactions.count()).toBe(1)
})
it('serializes concurrent writes, only acknowledges after close and writes newer commits', async () => {
  const { io, adapter, files } = fixture()
  let resume!: () => void, started!: () => void
  const gate = new Promise<void>((r) => (resume = r))
  const reached = new Promise<void>((r) => (started = r))
  io.onClose = async () => {
    started()
    await gate
  }
  const a = backupNow(false, adapter)
  await reached
  expect(await metadata()).toMatchObject({ status: 'Backup in Progress', pending: true })
  expect((await metadata()).last).toBeUndefined()
  await saveTransaction(entry())
  const b = backupNow(false, adapter)
  resume()
  await Promise.all([a, b])
  expect(io.maximum).toBe(1)
  expect(io.writes).toBe(2)
  expect(parseBackup(files.get(filename(morning))!).data.transactions).toHaveLength(1)
  expect(await metadata()).toMatchObject({ status: 'Backup Successful', pending: false })
})
it('debounces for two seconds, notices midnight and skips inactive days', async () => {
  const { io, adapter, files } = fixture()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const scheduler = new Scheduler(adapter)
  scheduler.schedule()
  vi.advanceTimersByTime(1250)
  scheduler.schedule()
  vi.advanceTimersByTime(1999)
  expect(io.writes).toBe(0)
  vi.advanceTimersByTime(1)
  await exclusive(async () => {})
  expect(io.writes).toBe(1)
  for (const date of [23, 26]) {
    io.now = new Date(2026, 11, date, 0, 0)
    scheduler.check()
    vi.advanceTimersByTime(2000)
    await exclusive(async () => {})
  }
  scheduler.stop()
  expect([...files.keys()]).toEqual(
    [22, 23, 26].map((n) => '12-' + n + '-2026_expense-tracker.json'),
  )
})
it('formats filenames using the local day on both sides of UTC midnight', () => {
  for (const hour of [0, 23]) {
    const now = new Date(2026, 11, 22, hour, 30)
    expect(day(now)).toBe('2026-12-22')
    expect(filename(now)).toBe('12-22-2026_expense-tracker.json')
  }
})
it('neutralizes spreadsheet formulas and escapes text', () => {
  expect(csv([['  =2+2', '"hello"', -4]])).toBe('"\'  =2+2","""hello""",-4.00')
  expect(excel([['@A1<>']])).toContain("'@A1&lt;&gt;")
})
