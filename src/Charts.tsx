import { Select } from './components/ui/select'
import { useState } from 'react'
import {
  ResponsiveContainer,
  ComposedChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Area,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import {
  addDays,
  addMonths,
  addHours,
  addWeeks,
  addYears,
  parseISO,
  format,
  differenceInDays,
  startOfWeek,
} from 'date-fns'
import { ChartPie, Wallet } from 'lucide-react'
import {
  within,
  balances,
  byPeriod,
  groupKey,
  money,
  flow,
  type Range,
  type Interval,
} from './finance'
import { day, localTime, type Entry } from './model'
import { Empty, Panel, useTracker, Mark } from './ui'

const teal = '#0ba586',
  coral = '#f37969'
const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted)', fontSize: 12 } }
const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
function series(rows: Entry[], range: Range, unit?: Interval) {
  const from = parseISO(range.from),
    to = parseISO(range.to)
  const days = differenceInDays(to, from)
  const hourly = days === 0 && !unit
  const interval = unit ?? (days > 1200 ? 'Yearly' : days > 65 ? 'Monthly' : 'Daily')
  const totals = byPeriod(rows, interval)
  const start =
    interval === 'Weekly'
      ? startOfWeek(from, { weekStartsOn: 1 })
      : interval === 'Monthly'
        ? new Date(from.getFullYear(), from.getMonth(), 1)
        : interval === 'Yearly'
          ? new Date(from.getFullYear(), 0, 1)
          : from
  const step = hourly
    ? addHours
    : interval === 'Weekly'
      ? addWeeks
      : interval === 'Monthly'
        ? addMonths
        : interval === 'Yearly'
          ? addYears
          : addDays
  const pattern = hourly
    ? 'ha'
    : interval === 'Yearly'
      ? 'yyyy'
      : interval === 'Monthly'
        ? days > 365
          ? 'MMM yy'
          : 'MMM'
        : days === 6
          ? 'EEE'
          : 'MMM d'
  const points = []
  const end = hourly ? addHours(from, 23) : to
  for (let d = start; d <= end && points.length < 500; d = step(d, 1)) {
    const key = localTime(d)
    const sum = hourly
      ? flow(rows.filter((r) => r.date.startsWith(key.slice(0, 13))))
      : totals.get(groupKey(key, interval))
    points.push({ label: format(d, pattern), income: sum?.income ?? 0, expense: sum?.expense ?? 0 })
  }
  return points
}
export function CashChart({ rows, range, unit }: { rows: Entry[]; range: Range; unit?: Interval }) {
  const [view, set] = useState('Income vs expenses')
  const { data: records } = useTracker()
  const monthly = view === 'Monthly spending'
  const trends = monthly || view === 'Spending trend'
  const end = parseISO(range.to)
  const year = {
    from: day(addMonths(new Date(end.getFullYear(), end.getMonth(), 1), -11)),
    to: range.to,
  }
  const data = monthly
    ? series(within(records.transactions, year), year, 'Monthly')
    : series(rows, range, unit)
  const max = Math.max(...data.flatMap((d) => [trends ? 0 : d.income, d.expense]))
  const bars = view === 'Bar chart' || data.length === 1
  return (
    <Panel
      className="cash-chart"
      title="Cash flow"
      action={
        <Select
          label="Chart view"
          variant="compact"
          align="end"
          value={view}
          onChange={set}
          options={[
            'Income vs expenses',
            ...(!unit ? ['Monthly spending'] : []),
            'Spending trend',
            'Bar chart',
          ]}
        />
      }
    >
      <div className="legend">
        {!trends && (
          <span>
            <i style={{ background: teal }} />
            Income
          </span>
        )}
        <span>
          <i style={{ background: coral }} />
          Expenses{monthly && ' · Last 12 months'}
        </span>
      </div>
      <div className="plot">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ComposedChart data={data} margin={{ left: 0, right: 16, top: 12, bottom: 0 }}>
            <defs>
              {[teal, coral].map((color, i) => (
                <linearGradient key={color} id={'shade' + i} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.19} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
            <XAxis
              {...axis}
              dataKey="label"
              minTickGap={20}
              tickMargin={12}
              height={34}
              interval="preserveStartEnd"
            />
            <YAxis
              {...axis}
              tickMargin={9}
              width={55}
              tickCount={5}
              domain={max ? [0, 'auto'] : [0, 100000]}
              tickFormatter={(n) => '₱' + short.format(n / 100)}
            />
            <Tooltip
              contentStyle={{
                borderRadius: 12,
                borderColor: 'var(--line)',
                background: 'var(--surface)',
              }}
              formatter={(v) => money(Number(v))}
            />
            {['income', 'expense'].map((key, i) =>
              trends && !i ? null : bars ? (
                <Bar
                  key={key}
                  dataKey={key}
                  name={i ? 'Expenses' : 'Income'}
                  fill={i ? coral : teal}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
              ) : (
                <Area
                  key={key}
                  dataKey={key}
                  name={i ? 'Expenses' : 'Income'}
                  type="monotone"
                  fill={`url(#shade${i})`}
                  stroke={i ? coral : teal}
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
              ),
            )}
          </ComposedChart>
        </ResponsiveContainer>
        {!max && (
          <div className="plot-message">No {trends ? 'expenses' : 'activity'} for this period</div>
        )}
      </div>
      {data.length === 500 && (
        <small>Showing the first 500 intervals. Narrow the dates for more detail.</small>
      )}
    </Panel>
  )
}
const donutRadius = 74

export function Distribution({ rows, accounts = false }: { rows: Entry[]; accounts?: boolean }) {
  const { data } = useTracker()
  const list = (
    accounts
      ? balances(data.accounts, data.transactions).map((a) => ({ ...a, value: a.balance }))
      : data.categories.map((c) => ({
          ...c,
          value: flow(rows.filter((t) => t.categoryId === c.id)).expense,
        }))
  )
    .filter((r) => r.value !== 0)
    .sort((a, b) => b.value - a.value)
  const positive = list.filter((r) => r.value > 0)
  return (
    <Panel title={accounts ? 'Account balances' : 'Expenses by category'}>
      {!!positive.length && (
        <div style={{ height: 2 * (donutRadius + 6) }}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <PieChart>
              <Pie
                data={positive}
                dataKey="value"
                nameKey="name"
                innerRadius={52}
                outerRadius={donutRadius}
                paddingAngle={0}
                startAngle={90}
                endAngle={-270}
                isAnimationActive={false}
                stroke="none"
              >
                {positive.map((c) => (
                  <Cell key={c.id} fill={c.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  borderColor: 'var(--line)',
                  background: 'var(--surface)',
                }}
                formatter={(v) => money(Number(v))}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
      {accounts && positive.length < list.length && (
        <small>Chart includes positive balances only.</small>
      )}
      {list.map((c, i) => (
        <div className="row" key={c.id}>
          <Mark item={c} />
          <div className="grow">
            {c.name}
            {!i && !accounts && <small>Highest spending</small>}
          </div>
          <strong>{money(c.value)}</strong>
        </div>
      ))}
      {!list.length && (
        <Empty
          title={accounts ? 'No account balances yet' : 'No spending to show'}
          icon={accounts ? Wallet : ChartPie}
        >
          {accounts
            ? 'Add an opening balance or record income.'
            : 'Record expenses to see your top category.'}
        </Empty>
      )}
    </Panel>
  )
}
