import { differenceInCalendarDays, parseISO, addDays } from 'date-fns'
import { day, type Data } from './model'
import { debtOverview } from './debt'
import { money } from './finance'

export type ReminderPreferences = {
  id: 'device'
  device?: string
  bills: boolean
  debts: boolean
  days: number[]
  dueToday: boolean
  overdue: boolean
  private: boolean
}

export const defaults: ReminderPreferences = {
  id: 'device',
  bills: true,
  debts: true,
  days: [3, 1],
  dueToday: true,
  overdue: true,
  private: true,
}
export function manilaDay(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10)
}

type Due = { name: string; amount: number; date: string }

export function outstanding(data: Data, prefs: ReminderPreferences) {
  const rows: Due[] = []
  if (prefs.bills) {
    for (const { name, amount, date } of data.recurringTransactions)
      rows.push({ name, amount, date })
  }
  if (prefs.debts && data.debts.length) {
    for (const p of debtOverview(data, manilaDay()).plans) {
      if (p.due && p.remaining)
        rows.push({ name: p.account.name, amount: p.dueAmount, date: p.due })
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}

// One wake-up per device per day. No names, balances or bill IDs are sent to Vercel.
export function calendar(rows: Due[], prefs: ReminderPreferences) {
  const dates = new Set<string>()
  for (const row of rows) {
    if (prefs.dueToday) dates.add(row.date)
    for (const lead of prefs.days) dates.add(day(addDays(parseISO(row.date), -lead)))
  }
  const first = rows[0]
  return {
    dates: [...dates].sort(),
    dailyFrom: prefs.overdue && first ? day(addDays(parseISO(first.date), 1)) : null,
  }
}

export const generic = 'Open Saldo to review your payment schedule.'
export function reminderText(rows: Due[], prefs: ReminderPreferences, today: string) {
  const matches = rows.flatMap((row) => {
    const days = differenceInCalendarDays(parseISO(row.date), parseISO(today))
    if (!(days < 0 ? prefs.overdue : days === 0 ? prefs.dueToday : prefs.days.includes(days)))
      return []
    const when =
      days < 0
        ? 'overdue'
        : days === 0
          ? 'due today'
          : days === 1
            ? 'due tomorrow'
            : 'due in ' + days + ' days'
    return [
      prefs.private ? 'A payment is ' + when : row.name + ' · ' + money(row.amount) + ' ' + when,
    ]
  })
  if (!matches.length) return generic
  if (prefs.private && matches.length > 1)
    return 'You have ' + matches.length + ' payment reminders. Open Saldo to review them.'
  return (
    matches.slice(0, 3).join('\n') +
    (matches.length > 3 ? '\n+' + (matches.length - 3) + ' more' : '')
  )
}
