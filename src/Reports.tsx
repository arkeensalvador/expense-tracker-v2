import { Select } from './components/ui/select'
import { useState } from 'react'
import { Printer, Download } from 'lucide-react'
import { Panel, useTracker } from './ui'
import {
  intervals,
  byPeriod,
  utilization,
  flow,
  within,
  matchesAccount,
  change,
  money,
  type Interval,
  type Range,
} from './finance'
import { CashChart, Distribution } from './Charts'
import { Entries, BudgetRow } from './Records'
import { exportSheet, type Sheet } from './export'

export function Reports({ range }: { range: Range }) {
  const { data } = useTracker()
  const [unit, setUnit] = useState<Interval>('Daily')
  const [account, set] = useState('')
  const rows = within(data.transactions, range)
    .filter((t) => !account || matchesAccount(t, account))
    .sort((a, b) => b.date.localeCompare(a.date))
  const budgets = data.budgets.filter(
    (b) => b.month >= range.from.slice(0, 7) && b.month <= range.to.slice(0, 7),
  )
  const groups = Array.from(byPeriod(rows, unit)).reverse()
  const totals = flow(rows)
  const name = (id: string | null) => data.accounts.find((a) => a.id === id)?.name ?? ''
  const category = (id: string | null) => data.categories.find((c) => c.id === id)?.name ?? ''
  const sheet: Sheet = [
    ['Saldo report (PHP)', range.from, range.to, name(account) || 'All accounts'],
    [unit, 'Income', 'Expenses', 'Net cash flow'],
    ...groups.map(([key, g]) => [key, g.income / 100, g.expense / 100, g.net / 100]),
    ['Total', totals.income / 100, totals.expense / 100, totals.net / 100],
    [],
    ['Expense category', 'Amount'],
    ...data.categories
      .filter((c) => c.type === 'expense')
      .map((c) => [c.name, flow(rows.filter((t) => t.categoryId === c.id)).expense / 100]),
    [],
    ['Full monthly budgets (all accounts)', 'Category', 'Limit', 'Spent', 'Remaining', 'Used (%)'],
    ...budgets.map((b) => {
      const u = utilization(b, data.transactions)
      return [
        b.month,
        category(b.categoryId) || 'Overall',
        b.limit / 100,
        u.spent / 100,
        u.remaining / 100,
        u.percent,
      ]
    }),
    [],
    [
      'Date',
      'Type',
      'Account',
      'Destination',
      'Category',
      'Amount',
      'Description',
      'Payment method',
      'Tags',
    ],
    ...rows.map((t) => [
      t.date,
      t.type,
      name(t.accountId),
      name(t.toId),
      category(t.categoryId),
      t.amount / 100,
      t.description,
      t.method,
      t.tags.join(', '),
    ]),
  ]
  return (
    <div className="stack">
      <div className="inline-actions no-print" data-tour="reports-toolbar">
        <Select
          label="Group expenses by"
          value={unit}
          onChange={(value) => setUnit(value as Interval)}
          options={intervals}
        />
        <Select
          label="Report account"
          value={account}
          onChange={set}
          options={[
            { value: '', label: 'All accounts' },
            ...data.accounts.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
        <button className="btn" onClick={() => exportSheet(sheet)}>
          <Download />
          CSV
        </button>
        <button className="btn" onClick={() => exportSheet(sheet, true)}>
          <Download />
          Excel
        </button>
        <button className="btn" onClick={() => window.print()}>
          <Printer />
          Print
        </button>
      </div>
      <p>
        {range.from} – {range.to} · {name(account) || 'All accounts'}
      </p>
      <CashChart rows={rows} range={range} unit={unit} />
      <Panel title={unit + ' breakdown'}>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{unit === 'Weekly' ? 'Week of' : 'Period'}</th>
                <th>Income</th>
                <th>Expenses</th>
                <th>Net cash flow</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(([key, g]) => (
                <tr key={key}>
                  <td>{key}</td>
                  <td>{money(g.income)}</td>
                  <td>{money(g.expense)}</td>
                  <td>{money(g.net)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Total</th>
                <th>{money(totals.income)}</th>
                <th>{money(totals.expense)}</th>
                <th>{money(totals.net)}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      </Panel>
      <div className="two-col">
        <Distribution rows={rows} />
        <Panel title="Budget performance">
          <small>Full months across all accounts</small>
          {budgets.map((b) => (
            <BudgetRow key={b.id} item={b} report />
          ))}
          {!budgets.length && <p className="mt-4">No limits for these months.</p>}
        </Panel>
      </div>
      <Panel title="Account transactions">
        {account && (
          <p className="muted mb-3">
            Balance change including transfers{' '}
            {money(rows.reduce((s, t) => s + change(t, account), 0))}
          </p>
        )}
        <Entries rows={rows} />
      </Panel>
    </div>
  )
}
