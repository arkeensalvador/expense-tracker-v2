import {
  startOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfYear,
  endOfMonth,
  endOfYear,
  endOfWeek,
} from 'date-fns'
import { day, UserError, type Account, type Entry, type Budget } from './model'

const php = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
export const money = (value: number) => php.format(value / 100)
export function amount(raw: string, allowSigned = false) {
  const text = raw.trim()
  if (!/^-?\d+(\.\d{1,2})?$/.test(text))
    throw new UserError('Enter an amount with up to two decimal places.')
  const [whole, fraction = ''] = text.replace('-', '').split('.')
  const value = Number(whole + fraction.padEnd(2, '0')) * (text.startsWith('-') ? -1 : 1)
  if (Math.abs(value) > 99999999999999)
    throw new UserError('Enter an amount no larger than ₱999,999,999,999.99.')
  if (!allowSigned && value <= 0) throw new UserError('Enter a valid amount greater than zero.')
  return value
}
export const matchesAccount = (t: Entry, id: string) => t.accountId === id || t.toId === id
export function change(t: Entry, id: string) {
  if (t.toId === id) return t.amount
  if (t.accountId !== id) return 0
  return t.type === 'income' ? t.amount : -t.amount
}
export function balances(accounts: Account[], rows: Entry[]) {
  const totals = new Map(accounts.map((a) => [a.id, a.opening]))
  for (const t of rows) {
    totals.set(t.accountId, totals.get(t.accountId)! + change(t, t.accountId))
    if (t.toId) totals.set(t.toId, totals.get(t.toId)! + t.amount)
  }
  return accounts.map((a) => ({ ...a, balance: totals.get(a.id)! }))
}
export function flow(rows: Entry[]) {
  let income = 0,
    expense = 0
  for (const t of rows)
    if (t.type === 'expense') expense += t.amount
    else if (t.type === 'income') income += t.amount
  return { income, expense, net: income - expense }
}
export function utilization(b: Budget, rows: Entry[]) {
  const spent = flow(
    rows.filter(
      (t) => t.date.startsWith(b.month) && (!b.categoryId || t.categoryId === b.categoryId),
    ),
  ).expense
  const percent = Math.floor((spent * 100) / b.limit)
  return {
    spent,
    remaining: b.limit - spent,
    percent,
    warning:
      percent >= 100
        ? 'Limit reached'
        : percent >= 80
          ? 'Near limit'
          : percent >= 50
            ? 'Half used'
            : '',
  }
}
export const periods = ['Today', 'This week', 'This month', 'This year', 'Custom range'] as const
export type Period = (typeof periods)[number]
export type Range = { from: string; to: string }
export function dates(p: Period, custom: Range, now = new Date()): Range {
  switch (p) {
    case 'Today':
      return { from: day(now), to: day(now) }
    case 'This week':
      return {
        from: day(startOfWeek(now, { weekStartsOn: 1 })),
        to: day(endOfWeek(now, { weekStartsOn: 1 })),
      }
    case 'This month':
      return { from: day(startOfMonth(now)), to: day(endOfMonth(now)) }
    case 'This year':
      return { from: day(startOfYear(now)), to: day(endOfYear(now)) }
    default:
      return custom
  }
}
export function within(rows: Entry[], { from, to }: Range) {
  return rows.filter((t) => (!from || t.date >= from) && (!to || t.date.slice(0, 10) <= to))
}
export const intervals = ['Daily', 'Weekly', 'Monthly', 'Yearly'] as const
export type Interval = (typeof intervals)[number]
export function groupKey(date: string, unit: Interval) {
  if (unit === 'Weekly') return day(startOfWeek(parseISO(date), { weekStartsOn: 1 }))
  return date.slice(0, unit === 'Daily' ? 10 : unit === 'Monthly' ? 7 : 4)
}
export function byPeriod(rows: Entry[], unit: Interval) {
  const result = new Map<string, ReturnType<typeof flow>>()
  for (const t of rows) {
    if (t.type === 'transfer') continue
    const key = groupKey(t.date, unit)
    const item = result.get(key) ?? { income: 0, expense: 0, net: 0 }
    item[t.type] += t.amount
    item.net = item.income - item.expense
    result.set(key, item)
  }
  return result
}
export const displayDate = (d: string, pattern = 'MMM d, yyyy') => format(parseISO(d), pattern)
export function duplicate(rows: Entry[], t: Entry) {
  return rows.some(
    (r) =>
      r.id !== t.id &&
      r.type === t.type &&
      r.amount === t.amount &&
      r.accountId === t.accountId &&
      r.toId === t.toId &&
      r.categoryId === t.categoryId &&
      r.date === t.date,
  )
}
