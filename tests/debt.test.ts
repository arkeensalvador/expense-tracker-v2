import 'fake-indexeddb/auto'
import { beforeEach, it, expect } from 'vitest'
import {
  db,
  deleteAccount,
  setup,
  snapshot,
  metadata,
  restore,
  save,
  remove,
  saveTransaction,
  DuplicateError,
} from '../src/db'
import {
  accountType,
  canUseAccount,
  expenseMethod,
  initialData,
  localTime,
  parseBackup,
  portable,
  uuid,
} from '../src/model'
import {
  debtOverview,
  dueLabel,
  forecast,
  savePlan,
  recordPayment,
  stopTracking,
} from '../src/debt'
import { balances, flow } from '../src/finance'

const [cash, card] = initialData().accounts
const terms = {
  kind: 'Personal loan' as const,
  monthly: 11000,
  annualRate: 1200,
  firstDue: '2026-01-31',
}
async function start() {
  await savePlan(terms, { name: 'Loan', opening: 100000 })
  const {
    debts: [debt],
  } = await snapshot()
  return { debtId: debt.id, accountId: cash.id, total: 11000, interest: 1000, date: localTime() }
}
const summary = async () => debtOverview(await snapshot(), '2026-02-01')
beforeEach(async () => {
  await db.delete()
  await db.open()
  await setup()
  await save('accounts', { ...cash, opening: 200000 })
})

it('projects monthly interest and preserves month-end anchors without posting entries', async () => {
  await start()
  const overview = await summary()
  expect(overview).toMatchObject({ total: 100000, balance: 200000, netWorth: 100000 })
  expect(dueLabel(overview.upcoming[0])).toBe('1 day overdue')
  const plan = overview.plans[0]
  const { rows, paidOff } = forecast(plan)
  expect(rows[0]).toEqual({ date: '2026-01-31', payment: 11000, interest: 1000, balance: 90000 })
  expect(rows[1].date).toBe('2026-02-28')
  expect(rows[2].date).toBe('2026-03-31')
  expect(paidOff).toBe(true)
  expect(rows.at(-1)?.balance).toBe(0)
  expect(forecast({ ...plan, debt: { ...plan.debt, monthly: 900 }, dueAmount: 900 }).paidOff).toBe(
    false,
  )
  expect((await snapshot()).transactions).toEqual([])
})
it('handles partial installments, paired corrections and reversal from either transaction', async () => {
  const p = await start()
  await recordPayment({ ...p, total: 5000, interest: 425 })
  const plan = (await summary()).plans[0]
  expect(plan).toMatchObject({ due: '2026-01-31', dueAmount: 6000, remaining: 95425 })
  expect(forecast(plan).rows[0]).toMatchObject({ interest: 575, payment: 6000, balance: 90000 })
  const entryId = plan.history[0].entry.id
  await recordPayment({ ...p, entryId })
  const data = await snapshot()
  expect(data.transactions).toHaveLength(2)
  expect(flow(data.transactions)).toEqual({ income: 0, expense: 1000, net: -1000 })
  expect(balances(data.accounts, data.transactions).find((a) => a.id === cash.id)?.balance).toBe(
    189000,
  )
  expect(await summary()).toMatchObject({
    netWorth: 99000,
    total: 90000,
    plans: [{ progress: 10, due: '2026-02-28' }],
  })
  await expect(saveTransaction(plan.history[0].entry)).rejects.toThrow('split payment')
  await remove('transactions', [data.transactions.find((t) => t.interestFor)!.id], 'delete')
  expect((await snapshot()).transactions).toHaveLength(0)
  expect((await summary()).plans[0].due).toBe('2026-01-31')
  await recordPayment(p)
  await remove('transactions', [(await summary()).plans[0].history[0].entry.id], 'delete')
  expect((await snapshot()).transactions).toHaveLength(0)
})
it('rejects invalid payments atomically, checks duplicates and clears reminders at payoff', async () => {
  const p = await start()
  await recordPayment(p)
  const before = await snapshot()
  await expect(recordPayment(p)).rejects.toBeInstanceOf(DuplicateError)
  await expect(recordPayment({ ...p, accountId: p.debtId })).rejects.toThrow('active payment')
  await expect(recordPayment({ ...p, total: 91001 })).rejects.toThrow('Principal')
  await expect(recordPayment({ ...p, date: '2999-01-01T09:00' })).rejects.toThrow(
    'after it happens',
  )
  await expect(recordPayment({ ...p, interest: p.total })).rejects.toThrow('less than')
  expect(await snapshot()).toEqual(before)
  await recordPayment(p, true)
  expect((await summary()).plans[0].due).toBe('2026-03-31')
  await recordPayment({ ...p, total: 80000, interest: 0 })
  expect(await summary()).toMatchObject({
    total: 0,
    upcoming: [],
    plans: [{ due: null, progress: 100 }],
  })
  expect(dueLabel((await summary()).plans[0])).toBe('Paid off')
})
it('keeps unpaid debts in due date order ahead of paid-off plans', async () => {
  const first = await start()
  await recordPayment({ ...first, total: 100000, interest: 0 })
  await savePlan({ ...terms, firstDue: '2026-02-18' }, { name: 'Later', opening: 41000 })
  await savePlan({ ...terms, firstDue: '2026-02-01' }, { name: 'Today', opening: 32000 })
  const overview = await summary()
  expect(overview.plans.map((p) => p.account.name)).toEqual(['Today', 'Later', 'Loan'])
  expect(overview.upcoming.map(dueLabel)).toEqual(['Due today'])
})

it('links an existing balance once and leaves earlier transfers out of the new schedule', async () => {
  await save('accounts', { ...card, opening: -100000 })
  const stamp = '2020-01-01T10:00:00.000Z'
  await saveTransaction({
    id: uuid(),
    accountId: cash.id,
    toId: card.id,
    type: 'transfer',
    date: '2020-01-01T10:00',
    amount: 11000,
    categoryId: null,
    description: '',
    method: 'Cash',
    tags: [],
    createdAt: stamp,
    updatedAt: stamp,
    receipt: null,
  })
  const before = await summary()
  await savePlan({ ...terms, kind: 'Credit card' }, { link: card.id, name: card.name })
  const overview = await summary()
  expect(overview.netWorth).toBe(before.netWorth)
  expect(overview.plans[0]).toMatchObject({ paid: 11000, remaining: 89000, due: '2026-01-31' })
  await expect(savePlan(terms, { link: card.id, name: card.name })).rejects.toThrow('already')
  await expect(deleteAccount(overview.plans[0].account, true, 'delete')).rejects.toThrow('in use')
  await expect(stopTracking(card.id, 'DELETE')).rejects.toThrow('confirm')
  expect(await summary()).toEqual(overview)
  await stopTracking(card.id, 'delete')
  expect(await summary()).toEqual(before)
})
it('keeps the corrected payment intact when merging an older split', async () => {
  const p = await start()
  await recordPayment(p)
  const file = portable(await snapshot())
  const entryId = (await summary()).plans[0].history[0].entry.id
  await expect(recordPayment({ ...p, entryId, interest: 0 })).rejects.toThrow('confirm')
  expect((await snapshot()).transactions).toHaveLength(2)
  await recordPayment({ ...p, entryId, interest: 0 }, false, 'delete')
  await restore(file, 'merge', (await metadata()).revision)
  expect((await snapshot()).transactions).toHaveLength(1)
  expect(await summary()).toMatchObject({ netWorth: 100000, total: 89000 })
})

it('restores paired payments, rejects dangling links and upgrades version one backups', async () => {
  const p = await start()
  await recordPayment(p)
  const backup = portable(await snapshot())
  const file = parseBackup(JSON.stringify(backup))
  const old = JSON.stringify({ ...portable(initialData()), schemaVersion: 1 }, (key, val) =>
    key === 'debts' ? undefined : val,
  )
  await restore(parseBackup(old), 'replace', (await metadata()).revision, 'delete')
  expect((await snapshot()).debts).toEqual([])
  await restore(file, 'merge', (await metadata()).revision)
  expect((await summary()).plans[0]).toMatchObject({
    remaining: 90000,
    history: [{ total: 11000 }],
  })
  // Merge keeps the local opening balance on the existing cash account.
  expect((await summary()).netWorth).toBe(-101000)
  await restore(file, 'replace', (await metadata()).revision, 'delete')
  expect((await summary()).netWorth).toBe(99000)
  backup.data.transactions = backup.data.transactions.filter((t) => t.interestFor)
  expect(() => parseBackup(JSON.stringify(backup))).toThrow('principal transfer')
  await stopTracking(p.debtId, 'delete')
  const after = await snapshot()
  expect(after.transactions).toHaveLength(2)
  expect(after.transactions.some((t) => t.interestFor)).toBe(false)
  expect((await summary()).netWorth).toBe(99000)
})

it('suggests methods for older backups and respects explicit account types', () => {
  const data = initialData()
  for (const a of data.accounts) delete a.accountType
  const restored = parseBackup(JSON.stringify(portable(data))).data
  expect(restored.accounts.map((a) => expenseMethod(restored, a.id))).toEqual([
    'Cash',
    'E-wallet',
    'E-wallet',
    'Bank transfer',
    'Bank transfer',
  ])
  restored.accounts[1].accountType = 'Credit card'
  expect(accountType(restored.accounts[1])).toBe('Credit card')
  expect(expenseMethod(restored, card.id)).toBe('Credit card')
  expect(canUseAccount(restored, restored.accounts[1], 'transfer')).toBe(false)
})

it.each(['Credit card', 'Personal loan', 'Installment plan'] as const)(
  'enforces account roles for %s',
  async (kind) => {
    await savePlan({ ...terms, kind }, { name: 'Tracked', opening: 100000 })
    const data = await snapshot()
    const account = data.accounts.find((a) => a.id === data.debts[0].id)!
    for (const role of ['income', 'expense', 'transfer', 'destination'] as const) {
      expect(canUseAccount(data, account, role)).toBe(
        kind === 'Credit card' && (role === 'expense' || role === 'destination'),
      )
    }
    const stamp = new Date().toISOString()
    await expect(
      saveTransaction({
        id: uuid(),
        accountId: account.id,
        toId: cash.id,
        type: 'transfer',
        amount: 100,
        date: localTime(),
        categoryId: null,
        description: '',
        method: 'Transfer',
        receipt: null,
        tags: [],
        createdAt: stamp,
        updatedAt: stamp,
      }),
    ).rejects.toThrow('eligible account')
  },
)
