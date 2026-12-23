import Dexie, { type Table } from 'dexie'
import { addWeeks, addMonths, addYears, getDaysInMonth, parseISO, setDate } from 'date-fns'
import {
  application,
  canUseAccount,
  tables,
  parseData,
  initialData,
  UserError,
  day,
  budgetKey,
  portable,
  parseBackup,
  type Data,
  type Account,
  type TableName,
  type Backup,
  type Entry,
  type Bill,
} from './model'
import { duplicate, matchesAccount } from './finance'
import type { ReminderPreferences } from './reminders'

export type Status =
  | 'Backup Disabled'
  | 'Backup Enabled'
  | 'Permission Required'
  | 'Backup in Progress'
  | 'Backup Successful'
  | 'Backup Failed'
export interface Metadata {
  id: 'backup'
  folder?: FileSystemDirectoryHandle
  enabled: boolean
  paused: boolean
  revision: number
  pending: boolean
  status: Status
  last?: string
  filename?: string
  error?: string
}
export const db = new Dexie(application) as Dexie & {
  [K in TableName]: Table<Data[K][number], string>
} & {
  backupMetadata: Table<Metadata, string>
  notifications: Table<ReminderPreferences, string>
  snapshots: Table<{ id: string; content: Backup }, string>
}
db.version(1).stores({
  transactions: 'id,date,type,accountId,toId,categoryId,[type+date],[accountId+date],*tags',
  categories: 'id,type,name',
  accounts: 'id,name',
  budgets: 'id,month,categoryId',
  savingsGoals: 'id,date',
  recurringTransactions: 'id,date,accountId,categoryId',
  settings: 'id',
  backupMetadata: 'id',
})
db.version(2).stores({ snapshots: 'id' })
db.version(3).stores({ debts: 'id,firstDue,kind' })
// Push permissions and subscriptions belong to this installation, never to a portable backup.
db.version(4).stores({ notifications: 'id' })
const dataTables = tables.map((k) => db.table(k))
const all = [...dataTables, db.backupMetadata]
async function readData(): Promise<Data> {
  return Object.fromEntries(
    await Promise.all(tables.map(async (k) => [k, await db[k].toArray()])),
  ) as Data
}
export const snapshot = () => db.transaction('r', dataTables, readData)
export async function metadata() {
  return (await db.backupMetadata.get('backup'))!
}
export async function setup() {
  await db.transaction('rw', all, async () => {
    if (await metadata()) return
    const d = initialData()
    for (const k of tables) if (!(await db[k].count())) await db.table(k).bulkPut(d[k])
    await db.backupMetadata.put({
      id: 'backup',
      enabled: false,
      paused: false,
      pending: true,
      revision: 0,
      status: 'Backup Disabled',
    })
  })
}
export async function updateMeta(patch: Partial<Metadata>) {
  await db.backupMetadata.update('backup', patch)
}
async function dirty(paused = false) {
  const m = await metadata()
  await updateMeta({
    revision: m.revision + 1,
    pending: true,
    ...(paused
      ? { paused: true, status: 'Backup Disabled' as const }
      : m.status === 'Backup Successful'
        ? { status: m.enabled ? ('Backup Enabled' as const) : ('Backup Disabled' as const) }
        : {}),
  })
}
export const DELETE_WORD = 'delete'
function requireDeletion(confirmation?: string) {
  if (confirmation !== DELETE_WORD) throw new UserError('Type delete to confirm.')
}

export function mutate(edit: (data: Data) => void, confirmation?: string) {
  return db.transaction('rw', all, async () => {
    const current = await readData()
    const original = new Map(
      tables.map((k) => [k, new Map<string, object>(current[k].map((row) => [row.id, row]))]),
    )
    edit(current)
    const checked = parseData(current)
    for (const k of tables) {
      const prior = original.get(k)!
      const changed = checked[k].filter((item, i) => prior.get(item.id) !== current[k][i])
      const keep = new Set<string>(checked[k].map((r) => r.id))
      const removed = [...prior.keys()].filter((key) => !keep.has(key))
      if (changed.length) await db.table(k).bulkPut(changed)
      if (removed.length) {
        requireDeletion(confirmation)
        await db[k].bulkDelete(removed)
      }
    }
    await dirty()
  })
}
export function put<K extends TableName>(d: Data, k: K, value: Data[K][number]) {
  const rows = d[k] as Data[K][number][]
  const index = rows.findIndex((r) => r.id === value.id)
  if (index < 0) rows.push(value)
  else rows[index] = value
}
export const save = <K extends TableName>(k: K, value: Data[K][number]) =>
  mutate((d) => put(d, k, value))

export function setAccountArchived(id: string, archived: boolean) {
  return mutate((data) => {
    const account = data.accounts.find((a) => a.id === id)
    if (!account) throw new UserError('This account no longer exists.')
    put(data, 'accounts', { ...account, archived })
  })
}
export function accountUsage(data: Data, id: string) {
  return {
    transactions: data.transactions.filter((t) => matchesAccount(t, id)).length,
    bills: data.recurringTransactions.filter((b) => b.accountId === id).length,
  }
}

export function deleteAccount(account: Account, withPlan: boolean, confirmation: string) {
  return mutate((data) => {
    const { id } = account
    const current = data.accounts.find((a) => a.id === id)
    if (
      !current ||
      current.name !== account.name ||
      current.opening !== account.opening ||
      data.debts.some((d) => d.id === id) !== withPlan
    )
      throw new UserError('This account changed. Close this dialog and review the account again.')
    const { transactions, bills } = accountUsage(data, id)
    if (transactions || bills)
      throw new UserError('This account is in use. Its records have been kept.')
    if (withPlan) data.debts = data.debts.filter((d) => d.id !== id)
    data.accounts = data.accounts.filter((a) => a.id !== id)
  }, confirmation)
}

export const remove = (k: Exclude<TableName, 'accounts'>, ids: string[], confirmation: string) =>
  mutate((d) => {
    const keys = new Set(ids)
    if (k === 'transactions') {
      for (const t of d.transactions)
        if (t.interestFor && (keys.has(t.id) || keys.has(t.interestFor))) {
          keys.add(t.id)
          keys.add(t.interestFor)
        }
    }
    for (let i = d[k].length - 1; i >= 0; i--) if (keys.has(d[k][i].id)) d[k].splice(i, 1)
  }, confirmation)
export function reassignCategory(source: string, destination: string, confirmation: string) {
  return mutate((d) => {
    const old = d.categories.find((c) => c.id === source)
    const target = d.categories.find((c) => c.id === destination)
    if (!old || !target || source === destination || old.type !== target.type)
      throw new UserError('Choose another category of the same type.')
    const updatedAt = new Date().toISOString()
    d.transactions = d.transactions.map((t) =>
      t.categoryId === source ? { ...t, categoryId: destination, updatedAt } : t,
    )
    d.budgets = d.budgets.map((b) =>
      b.categoryId === source ? { ...b, categoryId: destination } : b,
    )
    d.recurringTransactions = d.recurringTransactions.map((b) =>
      b.categoryId === source ? { ...b, categoryId: destination } : b,
    )
    d.categories = d.categories.filter((c) => c.id !== source)
  }, confirmation)
}
function advance(b: Bill) {
  const date = parseISO(b.date)
  const next =
    b.interval === 'weekly'
      ? addWeeks(date, 1)
      : b.interval === 'monthly'
        ? addMonths(date, 1)
        : addYears(date, 1)
  return {
    ...b,
    date: day(
      b.interval === 'weekly' ? next : setDate(next, Math.min(b.anchor, getDaysInMonth(next))),
    ),
  }
}
export class DuplicateError extends UserError {}
export function saveTransaction(
  t: Entry,
  allowDuplicate = false,
  bill?: Bill,
  confirmation?: string,
) {
  return mutate((d) => {
    const savedReceipt = d.transactions.find((r) => r.id === t.id)?.receipt
    if (savedReceipt && savedReceipt !== t.receipt) requireDeletion(confirmation)
    if (d.transactions.some((r) => r.interestFor && (r.interestFor === t.id || r.id === t.id)))
      throw new UserError('Remove the split payment and record the corrected amounts together.')
    const source = d.accounts.find((a) => a.id === t.accountId)
    const target = d.accounts.find((a) => a.id === t.toId)
    if (
      (source && !canUseAccount(d, source, t.type)) ||
      (target && !canUseAccount(d, target, 'destination'))
    )
      throw new UserError(
        'Choose an eligible account. Use Record payment in Debts & Loans for loan repayments.',
      )
    if (!allowDuplicate && duplicate(d.transactions, t))
      throw new DuplicateError('A matching transaction exists at this time. Save another copy?')
    if (bill) {
      const current = d.recurringTransactions.find((b) => b.id === bill.id)
      if (!current || current.date !== bill.date)
        throw new UserError('This bill has changed. Reopen it before recording payment.')
      put(d, 'recurringTransactions', advance(current))
    }
    put(d, 'transactions', t)
  })
}

export function mergeData(local: Data, incoming: Data) {
  const result = { ...local }
  let conflicts = 0,
    added = 0,
    duplicates = 0
  const localTransactions = new Set(local.transactions.map((t) => t.id))
  for (const k of tables) {
    const rows = new Map<string, Data[TableName][number]>(local[k].map((item) => [item.id, item]))
    for (const item of incoming[k]) {
      const existing = rows.get(item.id)
      if (existing) {
        if (JSON.stringify(existing) === JSON.stringify(item)) duplicates++
        else conflicts++
      } else if (
        'interestFor' in item &&
        item.interestFor &&
        localTransactions.has(item.interestFor)
      ) {
        // Keep the local split intact when a previous backup contains a removed fee.
        conflicts++
      } else if (
        k === 'budgets' &&
        'limit' in item &&
        local.budgets.some((b) => budgetKey(b) === budgetKey(item))
      )
        conflicts++
      else {
        rows.set(item.id, item)
        added++
      }
    }
    Object.assign(result, { [k]: [...rows.values()] })
  }
  return { result, conflicts, added, duplicates }
}

let queue = Promise.resolve()
export function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(async () =>
    globalThis.navigator?.locks
      ? await navigator.locks.request(application + '-backup', job)
      : await job(),
  )
  queue = run.then(
    () => {},
    () => {},
  )
  return run
}
export function restore(
  file: Backup,
  mode: 'replace' | 'merge',
  revision: number,
  confirmation?: string,
) {
  const incoming = parseBackup(JSON.stringify(file)).data
  return exclusive(() =>
    db.transaction('rw', [...all, db.snapshots], async () => {
      if (mode === 'replace') requireDeletion(confirmation)
      if ((await metadata()).revision !== revision)
        throw new UserError('Your data changed. Preview the file again before restoring.')
      const local = await readData()
      const data = mode === 'replace' ? incoming : parseData(mergeData(local, incoming).result)
      if (mode === 'replace') await db.snapshots.put({ id: 'safety', content: portable(local) })
      for (const k of tables) {
        if (mode === 'replace') await db[k].clear()
        await db.table(k).bulkPut(data[k])
      }
      await dirty(true)
    }),
  )
}
export const backupState = () =>
  db.transaction('r', all, async () => ({ data: await readData(), meta: await metadata() }))
