import { useState } from 'react'
import {
  Eye,
  EyeOff,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  PiggyBank,
  Plus,
} from 'lucide-react'
import { type Range, within, flow, money, utilization, displayDate } from './finance'
import { debtOverview } from './debt'
import { DebtSummary } from './Debts'
import { saved } from './model'
import { Panel, LinkTo, useTracker } from './ui'
import { Accounts, Bills, Goals, Entries } from './Records'
import { CashChart, Distribution } from './Charts'
function Banknote() {
  return (
    <svg
      className="engraving"
      aria-hidden
      viewBox="0 0 460 230"
      preserveAspectRatio="none"
      fill="none"
    >
      <defs>
        <linearGradient id="ink" x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#7effce" stopOpacity=".08" />
          <stop offset=".65" stopColor="#6af8cc" stopOpacity=".7" />
          <stop offset="1" stopColor="#bdffeb" stopOpacity=".25" />
        </linearGradient>
      </defs>
      <g stroke="url(#ink)" strokeWidth=".85">
        {Array.from({ length: 47 }, (_, i) => (
          <path
            key={i}
            d={`M ${-30 + i * 5} 260 C ${185 + i * 3} ${140 + i * 4} ${260 - i * 1.7} ${290 - i * 5.8} ${345 + i * 3.3} ${75 + i * 3} S ${475 + i * 1.5} ${90 + i * 1.4} 540 ${-75 + i * 3}`}
          />
        ))}
      </g>
    </svg>
  )
}
function BudgetGauge({ period }: { period: string }) {
  const { data, edit, go } = useTracker()
  const b = data.budgets.find((b) => b.month === period && !b.categoryId)
  const spent = flow(data.transactions.filter((t) => t.date.startsWith(period))).expense
  const { percent, remaining, warning } = b
    ? utilization(b, data.transactions)
    : { percent: 0, remaining: 0, warning: '' }
  const color =
    percent >= 100
      ? '#ef6559'
      : percent >= 80
        ? '#e88424'
        : percent >= 50
          ? '#d29a32'
          : 'var(--primary)'
  return (
    <Panel
      title="Monthly budget"
      className="gauge-panel"
      action={
        <button className="icon-btn" aria-label="View budgets" onClick={() => go('Budgets')}>
          <ArrowUpRight size={19} />
        </button>
      }
    >
      <div className="gauge">
        <svg viewBox="0 0 250 130" aria-label={percent + '% used'} role="img">
          {Array.from({ length: 50 }, (_, i) => (
            <path
              key={i}
              d="M 15 123 L 31 123"
              stroke={i * 2 < percent ? color : 'var(--track)'}
              strokeWidth="4.1"
              strokeLinecap="round"
              transform={`rotate(${(i * 180) / 49} 125 123)`}
            />
          ))}
        </svg>
        <div>
          <b>{percent}%</b>
          <small>{warning || 'Budget used'}</small>
        </div>
      </div>
      <div className="budget-split">
        <div>
          <small>Spent</small>
          <strong>{money(spent)}</strong>
        </div>
        <div>
          <small>Remaining</small>
          <strong className={remaining < 0 ? 'negative' : ''}>{b ? money(remaining) : '—'}</strong>
        </div>
      </div>
      <button className="btn soft w-full" onClick={() => edit({ form: 'budget', item: b, period })}>
        {!b && <Plus />}
        {b ? 'Edit budget' : 'Set monthly budget'}
      </button>
    </Panel>
  )
}
export function Dashboard({ range }: { range: Range }) {
  const { data, edit, today } = useTracker()
  const [hidden, hide] = useState(false)
  const rows = within(data.transactions, range).sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  )
  const overview = debtOverview(data, today)
  const { balance } = overview
  const { income, expense, net } = flow(rows)
  const period = range.to.slice(0, 7)
  const savings = data.savingsGoals.reduce((n, g) => n + saved(g, period), 0)
  const stats = [
    { title: 'Total income', value: income, icon: ArrowDownLeft, tone: 'mint' },
    { title: 'Total expenses', value: expense, icon: ArrowUpRight, tone: 'peach' },
    { title: 'Net cash flow', value: net, icon: ArrowRightLeft, tone: 'blue' },
    { title: 'Monthly savings', value: savings, icon: PiggyBank, tone: 'violet' },
  ]
  return (
    <div className="stack">
      {period !== today.slice(0, 7) && (
        <p className="muted">Monthly savings and budget for {displayDate(period, 'MMMM yyyy')}</p>
      )}
      <div className="overview">
        <section className="balance" data-tour="balance">
          <Banknote />
          <div className="inline-actions">
            {overview.total ? 'Balance before debt' : 'Total balance'}
            <button
              aria-label={hidden ? 'Show balance' : 'Hide balance'}
              onClick={() => hide(!hidden)}
            >
              {hidden ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          <div className="balance-number">{hidden ? '••••••' : money(balance)}</div>
          <div className="quick">
            {(['income', 'expense'] as const).map((kind) => (
              <button key={kind} onClick={() => edit({ form: 'transaction', kind })}>
                {kind === 'income' ? <ArrowDownLeft /> : <ArrowUpRight />}Add {kind}
              </button>
            ))}
          </div>
        </section>
        <div className="summary" data-tour="stats">
          {stats.map(({ title, value, icon: Icon, tone }) => (
            <div key={title} className="stat">
              <span className={'mark ' + tone}>
                <Icon size={21} strokeWidth={2.1} />
              </span>
              <div>
                <span>{title}</span>
                <strong>{money(value)}</strong>
              </div>
            </div>
          ))}
        </div>
      </div>
      <DebtSummary summary={overview} dashboard hidden={hidden} />
      <div className="dashboard-row">
        <CashChart rows={rows} range={range} />

        <BudgetGauge period={period} />
      </div>
      <div className="dashboard-row" data-tour="dashboard-lists">
        <Panel title="Recent transactions" action={<LinkTo page="Transactions" />}>
          <Entries rows={rows.slice(0, 5)} />
        </Panel>
        <Panel title="Accounts" action={<LinkTo page="Accounts" />}>
          <Accounts compact />
        </Panel>
      </div>
      <div className="two-col">
        <Distribution rows={rows} />
        <Distribution rows={rows} accounts />
      </div>
      <div className="two-col">
        <Panel title="Upcoming bills" action={<LinkTo page="Upcoming bills" />}>
          <Bills compact />
        </Panel>
        <Panel title="Savings goals" action={<LinkTo page="Savings goals" />}>
          <Goals compact />
        </Panel>
      </div>
    </div>
  )
}
