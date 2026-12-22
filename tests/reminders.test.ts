import 'fake-indexeddb/auto'
import { it, expect } from 'vitest'
import { db, setup, snapshot } from '../src/db'
import { savePlan, recordPayment } from '../src/debt'
import { localTime, portable } from '../src/model'
import { calendar, defaults, generic, manilaDay, outstanding, reminderText } from '../src/reminders'

const payment = { date: '2027-01-02', name: 'Electricity', amount: 27100 }
it('bundles reminders by Manila date and carries overdue alerts through year boundaries', () => {
  expect(manilaDay(new Date('2026-12-31T15:59:00Z'))).toBe('2026-12-31')
  expect(manilaDay(new Date('2026-12-31T16:00:00Z'))).toBe('2027-01-01')
  const prefs = { ...defaults, days: [7, 3, 1] }
  expect(calendar([payment, payment], prefs)).toEqual({
    dates: ['2026-12-26', '2026-12-30', '2027-01-01', '2027-01-02'],
    dailyFrom: '2027-01-03',
  })
  expect(reminderText([payment], prefs, '2027-01-01')).toBe('A payment is due tomorrow')
  expect(reminderText([payment], prefs, payment.date)).toBe('A payment is due today')
  expect(reminderText([payment], prefs, '2027-01-03')).toBe('A payment is overdue')
  expect(reminderText([payment], { ...prefs, private: false }, payment.date)).toMatch(
    /Electricity.*271\.00/,
  )
  const off = { ...prefs, days: [], overdue: false, dueToday: false }
  expect(calendar([payment], off)).toEqual({ dates: [], dailyFrom: null })
  expect(reminderText([payment], off, '2027-01-03')).toBe(generic)
})

it('updates outstanding card and loan dates after payments and excludes the device from backups', async () => {
  await setup()
  await db.notifications.put({ ...defaults, device: 'private-token' })
  const terms = { monthly: 10000, annualRate: 0, firstDue: payment.date }
  await savePlan({ ...terms, kind: 'Credit card' }, { name: 'My card', opening: 20000 })
  await savePlan({ ...terms, kind: 'Personal loan' }, { name: 'Loan', opening: 10000 })
  const data = await snapshot()
  expect(JSON.stringify(portable(data))).not.toContain('private-token')
  expect(outstanding(data, defaults)).toHaveLength(2)
  expect(outstanding(data, { ...defaults, debts: false })).toHaveLength(0)
  for (const plan of data.debts) {
    await recordPayment({
      debtId: plan.id,
      accountId: data.accounts.find((a) => a.name === 'Cash')!.id,
      total: 10000,
      interest: 0,
      date: localTime(),
    })
  }
  expect(outstanding(await snapshot(), defaults)).toEqual([
    { name: 'My card', amount: 10000, date: '2027-02-02' },
  ])
})
