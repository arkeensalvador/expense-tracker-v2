import { addMonths, differenceInCalendarDays, parseISO } from 'date-fns'
import { balances, duplicate, money } from './finance'
import { canUseAccount, day, uuid, UserError, type Data, type Debt, type Entry } from './model'
import { mutate, put, DuplicateError } from './db'

export function debtOverview(data: Data, today: string) {
  const accounts = balances(data.accounts, data.transactions)
  const charges = new Map(
    data.transactions.filter((t) => t.interestFor).map((t) => [t.interestFor, t]),
  )
  const plans = data.debts
    .map((debt) => {
      const account = accounts.find((a) => a.id === debt.id)!
      const remaining = Math.max(0, -account.balance)
      const history = data.transactions
        .filter((t) => t.toId === debt.id)
        .map((t) => {
          const charge = charges.get(t.id)
          return {
            entry: t,
            charge,
            total: t.amount + (charge?.amount ?? 0),
            inSchedule: Date.parse(t.createdAt) >= Date.parse(debt.scheduleStart),
          }
        })
        .sort(
          (a, b) =>
            b.entry.date.localeCompare(a.entry.date) ||
            Date.parse(b.entry.createdAt) - Date.parse(a.entry.createdAt),
        )
      const paid = history.reduce((sum, row) => sum + row.entry.amount, 0)
      const credited = history.reduce((sum, p) => sum + (p.inSchedule ? p.total : 0), 0)
      const periods = Math.floor(credited / debt.monthly)
      const date = addMonths(parseISO(debt.firstDue), periods)
      const due = remaining && Number.isFinite(date.getTime()) ? day(date) : null
      const days = due ? differenceInCalendarDays(date, parseISO(today)) : null
      // The latest partial installment may already include this month's charges.
      // Within each payment, fees are applied before principal.
      const partial = credited % debt.monthly
      let unapplied = partial
      let chargesPaid = 0
      for (const row of history) {
        if (!unapplied) break
        if (!row.inSchedule) continue
        const portion = Math.min(unapplied, row.total)
        chargesPaid += Math.max(0, portion - row.entry.amount)
        unapplied -= portion
      }
      const firstInterest = Math.max(
        0,
        monthlyInterest(remaining + partial - chargesPaid, debt.annualRate) - chargesPaid,
      )
      const dueAmount = remaining ? Math.min(remaining + firstInterest, debt.monthly - partial) : 0
      const progress = remaining ? Math.floor((paid / (paid + remaining)) * 100) : 100
      return {
        debt,
        account,
        remaining,
        history,
        paid,
        due,
        days,
        dueAmount,
        firstInterest,
        progress,
        periods,
      }
    })
    .sort((a, b) => {
      if (!a.due || !b.due) return Number(!a.due) - Number(!b.due)
      return a.due.localeCompare(b.due)
    })
  const total = plans.reduce((sum, p) => sum + p.remaining, 0)
  const netWorth = accounts.reduce((sum, a) => sum + a.balance, 0)
  const upcoming = plans.filter((p) => p.days !== null && p.days <= 7)
  return { plans, total, netWorth, balance: netWorth + total, upcoming }
}
export type Plan = ReturnType<typeof debtOverview>['plans'][number]

// Annual rate in hundredths of a percent, rounded to the nearest centavo each month.
function monthlyInterest(balance: number, rate: number) {
  return Number((BigInt(balance) * BigInt(rate) + 60000n) / 120000n)
}
export function forecast(plan: Plan) {
  let balance = plan.remaining
  const rows = []
  const { debt } = plan
  for (let i = 0; balance > 0 && i < 600; i++) {
    const date = addMonths(parseISO(debt.firstDue), plan.periods + i)
    if (!Number.isFinite(date.getTime())) break
    const interest = i ? monthlyInterest(balance, debt.annualRate) : plan.firstInterest
    const payment = Math.min(i ? debt.monthly : plan.dueAmount, balance + interest)
    balance = balance + interest - payment
    rows.push({ date: day(date), payment, interest, balance })
    if (debt.monthly <= interest) break
  }
  return { rows, paidOff: balance === 0 }
}
export function dueLabel(plan: Plan) {
  if (!plan.remaining) return 'Paid off'
  const days = plan.days
  if (days === null) return 'Update schedule'
  if (days === 0) return 'Due today'
  if (days < 0) return -days + (-days === 1 ? ' day' : ' days') + ' overdue'
  if (days === 1) return 'Due tomorrow'
  return days <= 7 ? 'Due in ' + days + ' days' : 'Upcoming'
}

type Terms = Pick<Debt, 'kind' | 'annualRate' | 'monthly' | 'firstDue'>
export function savePlan(
  terms: Terms,
  options: { name: string; opening?: number; link?: string; edit?: Debt },
) {
  return mutate((data) => {
    const { name, opening, link, edit } = options
    const id = edit?.id ?? (link || uuid())
    const existing = data.debts.find((d) => d.id === id)
    if (edit && !existing) throw new UserError('This debt has been removed.')
    if (!edit && existing) throw new UserError('This account already has a repayment plan.')
    if (link || edit) {
      const account = data.accounts.find((a) => a.id === id)
      if (!account) throw new UserError('Choose an existing account.')
      if (link && balances([account], data.transactions)[0].balance >= 0)
        throw new UserError('Choose an account with an outstanding balance.')
      if (edit) put(data, 'accounts', { ...account, name })
    } else {
      if (!opening || opening <= 0)
        throw new UserError('Enter the outstanding balance as a positive amount.')
      put(data, 'accounts', {
        id,
        name,
        opening: -opening,
        archived: false,
        icon:
          terms.kind === 'Credit card'
            ? 'CreditCard'
            : terms.kind === 'Personal loan'
              ? 'Landmark'
              : 'ShoppingBag',
        color: '#08796c',
      })
    }
    const reset =
      !existing || existing.monthly !== terms.monthly || existing.firstDue !== terms.firstDue
    put(data, 'debts', {
      ...terms,
      id,
      scheduleStart: reset ? new Date().toISOString() : existing.scheduleStart,
    })
  })
}

export function stopTracking(id: string, confirmation: string) {
  return mutate((data) => {
    if (!data.debts.some((d) => d.id === id)) throw new UserError('This debt has been removed.')
    const incoming = new Set(data.transactions.filter((t) => t.toId === id).map((t) => t.id))
    data.transactions = data.transactions.map((t) =>
      t.interestFor && incoming.has(t.interestFor) ? { ...t, interestFor: undefined } : t,
    )
    data.debts = data.debts.filter((d) => d.id !== id)
  }, confirmation)
}

type Payment = {
  debtId: string
  accountId: string
  total: number
  interest: number
  date: string
  entryId?: string
}
export function recordPayment(payment: Payment, allowDuplicate = false, confirmation?: string) {
  return mutate((data) => {
    const { debtId, accountId, total, interest, date } = payment
    const plan = debtOverview(data, day()).plans.find((p) => p.debt.id === debtId)
    const previous = plan?.history.find((p) => p.entry.id === payment.entryId)
    if (payment.entryId && !previous) throw new UserError('This payment is no longer available.')
    if (!plan || (!plan.remaining && !previous))
      throw new UserError('This debt is no longer outstanding.')
    if (
      accountId === debtId ||
      !data.accounts.some(
        (a) => a.id === accountId && !a.archived && canUseAccount(data, a, 'transfer'),
      ) ||
      data.debts.some((d) => d.id === accountId)
    )
      throw new UserError('Choose an active payment account.')
    if (date.slice(0, 10) > day()) throw new UserError('Record a payment only after it happens.')
    if (interest < 0 || interest >= total)
      throw new UserError(
        'Interest and fees must be less than the payment. Record interest-only charges as an expense.',
      )
    const principal = total - interest
    const available = plan.remaining + (previous?.entry.amount ?? 0)
    if (principal > available)
      throw new UserError('Principal cannot exceed ' + money(available) + '.')
    const now = new Date().toISOString()
    const entry: Entry = {
      id: previous?.entry.id ?? uuid(),
      accountId,
      toId: debtId,
      amount: principal,
      type: 'transfer',
      categoryId: null,
      date,
      description: 'Payment · ' + plan.account.name,
      method: 'Debt payment',
      tags: ['Debt payment'],
      createdAt: previous?.entry.createdAt ?? now,
      updatedAt: now,
      receipt: null,
    }
    if (!allowDuplicate && duplicate(data.transactions, entry))
      throw new DuplicateError('A matching payment exists at this time. Record another payment?')
    put(data, 'transactions', entry)
    if (previous?.charge && !interest)
      data.transactions = data.transactions.filter((t) => t.id !== previous.charge?.id)
    if (interest) {
      const category = data.categories.find((c) => c.id === previous?.charge?.categoryId) ??
        data.categories.find((c) => c.type === 'expense' && c.name === 'Interest & fees') ?? {
          id: uuid(),
          name: 'Interest & fees',
          type: 'expense' as const,
          color: '#d57328',
          icon: 'Landmark' as const,
        }
      put(data, 'categories', category)
      put(data, 'transactions', {
        ...entry,
        id: previous?.charge?.id ?? uuid(),
        type: 'expense',
        amount: interest,
        toId: null,
        categoryId: category.id,
        description: 'Interest & fees · ' + plan.account.name,
        interestFor: entry.id,
      })
    }
  }, confirmation)
}
