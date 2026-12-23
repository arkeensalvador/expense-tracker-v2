import { z } from 'zod'
import { format } from 'date-fns'

export const application = 'personal-expense-tracker'
export const uuid = () => crypto.randomUUID()
export const day = (date = new Date()) => format(date, 'yyyy-MM-dd')
export const month = (date = new Date()) => format(date, 'yyyy-MM')
export const localTime = (date = new Date()) => format(date, "yyyy-MM-dd'T'HH:mm")
export class UserError extends Error {}
export function message(e: unknown) {
  if (e instanceof UserError) return e.message
  if (e instanceof Error && e.name === 'NotAllowedError')
    return 'Access denied. Check site permissions or export JSON manually.'
  if (e instanceof z.ZodError)
    return 'Some details are missing or invalid. Check your entries and try again.'
  if (e instanceof Error && /quota/i.test(e.name + e.message))
    return 'Browser storage is full. Export your data and free up space.'
  return 'Unable to save the change. Check your browser storage and try again.'
}

export const symbols = [
  'Utensils',
  'ShoppingBasket',
  'Car',
  'Zap',
  'ShoppingBag',
  'Popcorn',
  'HeartPulse',
  'GraduationCap',
  'House',
  'Tv',
  'Scissors',
  'Shapes',
  'Briefcase',
  'Laptop',
  'Wallet',
  'Gift',
  'Undo2',
  'TrendingUp',
  'Coffee',
  'Plane',
  'PawPrint',
  'Smartphone',
  'Landmark',
  'PiggyBank',
  'CreditCard',
  'Banknote',
  'Bike',
  'Music',
  'Dumbbell',
  'Shirt',
] as const
const id = z.uuid()
const name = z.string().trim().min(1).max(80)
const cents = z.int().min(-99999999999999).max(99999999999999)
const positive = cents.positive()
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const icon = z.enum(symbols)
const date = z.iso.date()
const category = z.strictObject({ id, name, type: z.enum(['income', 'expense']), color, icon })
export const accountTypes = [
  'Cash',
  'Bank account',
  'Savings account',
  'E-wallet',
  'Credit card',
  'Other',
] as const
const account = z.strictObject({
  id,
  name,
  accountType: z.enum(accountTypes).optional(),
  opening: cents,
  archived: z.boolean(),
  icon,
  color,
})
const debt = z.strictObject({
  id, // The matching account holds the balance and name.
  kind: z.enum(['Credit card', 'Personal loan', 'Installment plan']),
  annualRate: z.int().min(0).max(100000), // basis points
  monthly: positive,
  firstDue: date,
  scheduleStart: z.iso.datetime({ offset: true }),
})
const transaction = z.strictObject({
  interestFor: id.optional(),
  id,
  type: z.enum(['income', 'expense', 'transfer']),
  amount: positive,
  categoryId: id.nullable(),
  accountId: id,
  toId: id.nullable(),
  date: z.iso
    .datetime({ local: true, precision: -1 })
    .refine((d) => d.length === 16, 'Use local date and time'),
  description: z.string().trim().max(300),
  method: z.string().trim().min(1).max(50),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  receipt: z
    .string()
    .max(7100000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
    .nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
})
const budget = z.strictObject({
  id,
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  categoryId: id.nullable(),
  limit: positive,
})
const goal = z.strictObject({
  id,
  name,
  target: positive,
  date,
  entries: z.array(z.strictObject({ date, amount: cents })),
})
const recurring = z.strictObject({
  id,
  name,
  amount: positive,
  date,
  accountId: id,
  categoryId: id,
  interval: z.enum(['weekly', 'monthly', 'yearly']),
  anchor: z.int().min(1).max(31),
})
const settings = z.strictObject({ id: z.literal('preferences'), theme: z.enum(['light', 'dark']) })
const records = z.strictObject({
  transactions: z.array(transaction),
  categories: z.array(category),
  accounts: z.array(account),
  debts: z.array(debt),
  budgets: z.array(budget),
  savingsGoals: z.array(goal),
  recurringTransactions: z.array(recurring),
  settings: z.array(settings).length(1),
})
export type Data = z.infer<typeof records>
export type TableName = keyof Data
export type Entry = Data['transactions'][number]
export type Kind = Entry['type']
export type Account = Data['accounts'][number]
export type Debt = Data['debts'][number]
export type Category = Data['categories'][number]
export type Goal = Data['savingsGoals'][number]
export type Bill = Data['recurringTransactions'][number]
export type Budget = Data['budgets'][number]
export const tables = Object.keys(records.shape) as TableName[]
export const saved = (g: Goal, period = '') =>
  g.entries.reduce((n, e) => n + (e.date.startsWith(period) ? e.amount : 0), 0)
export const budgetKey = (b: Budget) => b.month + '-' + b.categoryId

export function validate(d: Data) {
  for (const k of tables) {
    if (new Set(d[k].map((r) => r.id)).size !== d[k].length)
      throw new UserError('Duplicate IDs in ' + k)
  }
  if (new Set(d.budgets.map(budgetKey)).size !== d.budgets.length)
    throw new UserError('Only one budget per category or overall limit is allowed each month.')
  const accounts = new Set(d.accounts.map((a) => a.id))
  const categories = new Map(d.categories.map((c) => [c.id, c.type]))
  const checkAccount = (key: string | null) => {
    if (!key || !accounts.has(key)) throw new UserError('Choose an existing account.')
  }
  const checkCategory = (key: string | null, type: string) => {
    if (!key || categories.get(key) !== type)
      throw new UserError(
        'A category is missing or in use. Reassign its transactions, bills and budgets first.',
      )
  }
  const debtIds = new Set(d.debts.map((debt) => debt.id))
  for (const debt of d.debts) checkAccount(debt.id)
  const entries = new Map(d.transactions.map((t) => [t.id, t]))
  const splits = new Set<string>()
  for (const t of d.transactions) {
    if (t.interestFor) {
      const principal = entries.get(t.interestFor)
      if (
        !principal ||
        principal.type !== 'transfer' ||
        !principal.toId ||
        !debtIds.has(principal.toId) ||
        t.type !== 'expense' ||
        t.accountId !== principal.accountId ||
        t.date !== principal.date ||
        splits.has(principal.id)
      )
        throw new UserError(
          'Interest must match one principal transfer from the same account and date.',
        )
      splits.add(principal.id)
    }
    checkAccount(t.accountId)
    if (t.type === 'transfer') {
      checkAccount(t.toId)
      if (t.toId === t.accountId || t.categoryId !== null)
        throw new UserError('Transfers require two different accounts and no category.')
    } else {
      if (t.toId !== null) throw new UserError('Only transfers can have a destination account.')
      checkCategory(t.categoryId, t.type)
    }
  }
  for (const b of d.recurringTransactions) {
    checkAccount(b.accountId)
    checkCategory(b.categoryId, 'expense')
  }
  for (const b of d.budgets) if (b.categoryId !== null) checkCategory(b.categoryId, 'expense')
  for (const g of d.savingsGoals)
    if (saved(g) < 0 || !Number.isSafeInteger(saved(g)))
      throw new UserError('Check the available savings for this goal.')
  const volume =
    d.transactions.reduce((sum, t) => sum + t.amount, 0) +
    d.accounts.reduce((sum, a) => sum + Math.abs(a.opening), 0) +
    d.savingsGoals.reduce(
      (sum, g) => sum + g.entries.reduce((n, e) => n + Math.abs(e.amount), 0),
      0,
    )
  if (!Number.isSafeInteger(volume))
    throw new UserError('Combined amounts exceed the safe calculation limit.')
  return d
}
export const parseData = (d: unknown) => validate(records.parse(d))
const schema = z.strictObject({
  application: z.literal(application),
  schemaVersion: z.literal(2),
  exportedAt: z.iso.datetime({ offset: true }),
  currency: z.literal('PHP'),
  data: records,
})
const legacy = schema.extend({
  schemaVersion: z.literal(1),
  data: records.omit({ debts: true }),
})
export type Backup = z.infer<typeof schema>
export function parseBackup(raw: string) {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new UserError('This file does not contain valid JSON.')
  }
  const resultFile = z.discriminatedUnion('schemaVersion', [legacy, schema]).safeParse(value)
  if (!resultFile.success)
    throw new UserError(
      'This file is incomplete or incompatible. Choose a JSON backup exported from Saldo.',
    )
  const parsed = resultFile.data
  const result: Backup =
    parsed.schemaVersion === 1
      ? { ...parsed, schemaVersion: 2, data: { ...parsed.data, debts: [] } }
      : parsed
  validate(result.data)
  return result
}
export function portable(data: Data, date = new Date()): Backup {
  return { application, schemaVersion: 2, currency: 'PHP', exportedAt: date.toISOString(), data }
}

const stableId = (n: number) => 'e13f83ab-1e35-4447-9901-' + String(n).padStart(12, '0')
const starterTypes = ['Cash', 'E-wallet', 'E-wallet', 'Bank account', 'Savings account'] as const
export function accountType(a: Account): (typeof accountTypes)[number] {
  if (a.accountType) return a.accountType
  // Original starter IDs remain stable when users rename their wallets.
  const starter = starterTypes.find((_, i) => a.id === stableId(50 + i))
  if (starter) return starter
  switch (a.icon) {
    case 'Banknote':
      return 'Cash'
    case 'Landmark':
      return 'Bank account'
    case 'PiggyBank':
      return 'Savings account'
    case 'Smartphone':
      return 'E-wallet'
    default:
      return 'Other'
  }
}
function effectiveType(data: Data, a: Account) {
  return data.debts.find((d) => d.id === a.id)?.kind ?? accountType(a)
}
export function canUseAccount(data: Data, a: Account, role: Kind | 'destination') {
  const type = effectiveType(data, a)
  if (type === 'Personal loan' || type === 'Installment plan') return false
  return type !== 'Credit card' || role === 'expense' || role === 'destination'
}
export function expenseMethod(data: Data, id: string) {
  const a = data.accounts.find((a) => a.id === id)
  if (!a) return 'Other'
  const type = data.debts.find((d) => d.id === id)?.kind ?? accountType(a)
  return type === 'Bank account' || type === 'Savings account' ? 'Bank transfer' : type
}
export function initialData(): Data {
  const categories = [
    'Food & Drinks',
    'Groceries',
    'Transportation',
    'Bills & Utilities',
    'Shopping',
    'Entertainment',
    'Healthcare',
    'Education',
    'Rent',
    'Subscriptions',
    'Personal Care',
    'Others',
    'Salary',
    'Freelance',
    'Allowance',
    'Gifts',
    'Refunds',
    'Investments',
    'Others',
  ]
  const colors = ['#dd7240', '#0e956d', '#4779d1', '#eb9d21', '#c85c96', '#8561cb', '#da5656']
  const icons: Account['icon'][] = ['Banknote', 'Smartphone', 'CreditCard', 'Landmark', 'PiggyBank']
  return {
    categories: categories.map((name, i) => ({
      id: stableId(i),
      name,
      type: i < 12 ? 'expense' : 'income',
      color: colors[i % colors.length],
      icon: symbols[i] ?? 'Shapes',
    })),
    accounts: ['Cash', 'GCash', 'Maya', 'Bank Account', 'Savings Account'].map((name, i) => ({
      name,
      id: stableId(50 + i),
      accountType: starterTypes[i],
      opening: 0,
      archived: false,
      icon: icons[i],
      color: ['#07866a', '#2265df', '#229750', '#7252c7', '#d57328'][i],
    })),
    transactions: [],
    debts: [],
    budgets: [],
    savingsGoals: [],
    recurringTransactions: [],
    settings: [{ id: 'preferences', theme: 'light' }],
  }
}
