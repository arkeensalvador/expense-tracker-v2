import { DatePicker } from './components/ui/date-picker'
import { Select } from './components/ui/select'
import { useState } from 'react'
import { DeleteAction, DeleteConfirmation } from './DeleteConfirmation'
import { DeleteAccount } from './DeleteAccount'
import {
  ArrowLeftRight,
  ArrowRight,
  Copy,
  Trash2,
  Pencil,
  Search,
  ReceiptText,
  ChevronLeft,
  ChevronRight,
  Plus,
  Archive,
  ArchiveRestore,
  Target,
  CalendarClock,
  ChartPie,
} from 'lucide-react'
import { addMonths, parseISO, format } from 'date-fns'
import { setAccountArchived, remove, reassignCategory } from './db'
import {
  saved,
  month,
  type Account,
  type Category,
  type Entry,
  type Budget,
  type Goal,
} from './model'
import { balances, displayDate, money, within, matchesAccount, utilization } from './finance'
import { useTracker, Mark, Action, DateInputs, Empty, Panel, run, Meter } from './ui'

export function Transactions({ account = '' }: { account?: string }) {
  const { data, edit } = useTracker()
  const [filter, set] = useState({
    search: '',
    category: '',
    account,
    type: '',
    from: '',
    to: '',
    sort: 'Newest first',
  })
  const [page, setPage] = useState(0)
  const [checked, check] = useState<string[]>([])
  const [deleting, setDeleting] = useState<string[]>([])
  function change(patch: Partial<typeof filter>) {
    set({ ...filter, ...patch })
    setPage(0)
    check([])
  }
  const rows = within(data.transactions, filter).filter(
    (t) =>
      (!filter.account || matchesAccount(t, filter.account)) &&
      (!filter.type || filter.type === t.type) &&
      (!filter.category || t.categoryId === filter.category) &&
      [
        t.description,
        t.type,
        t.method,
        ...t.tags,
        data.categories.find((c) => c.id === t.categoryId)?.name,
        ...data.accounts.filter((a) => matchesAccount(t, a.id)).map((a) => a.name),
      ]
        .join(' ')
        .toLowerCase()
        .includes(filter.search.toLowerCase()),
  )
  rows.sort((a, b) =>
    filter.sort === 'Highest amount'
      ? b.amount - a.amount
      : filter.sort === 'Lowest amount'
        ? a.amount - b.amount
        : filter.sort === 'Oldest first'
          ? a.date.localeCompare(b.date)
          : b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  )
  const last = Math.max(0, Math.ceil(rows.length / 30) - 1)
  const current = Math.min(page, last)
  const selected = rows.filter((t) => checked.includes(t.id)).map((t) => t.id)
  return (
    <Panel
      title={rows.length + ' transaction' + (rows.length === 1 ? '' : 's')}
      tour="transactions"
      action={
        selected.length > 0 && (
          <button className="btn danger" onClick={() => setDeleting(selected)}>
            Delete selected ({selected.length})
          </button>
        )
      }
    >
      {!!deleting.length && (
        <DeleteConfirmation
          title={
            'Delete ' +
            deleting.length +
            ' selected transaction' +
            (deleting.length === 1 ? '' : 's') +
            '?'
          }
          action="Delete selected"
          success={deleting.length === 1 ? 'Transaction deleted' : 'Selected transactions deleted'}
          close={() => setDeleting([])}
          onConfirm={async (word) => {
            await remove('transactions', deleting, word)
            check([])
          }}
        >
          <p>
            Linked principal and interest entries will be deleted together, even if only one is
            selected. This cannot be undone.
          </p>
        </DeleteConfirmation>
      )}
      <div className="filters" data-tour="tx-filters">
        <label className="search">
          <Search size={17} />
          <input
            aria-label="Search transactions"
            placeholder="Search transactions"
            value={filter.search}
            onChange={(e) => change({ search: e.target.value })}
          />
        </label>
        <Select
          label="Type"
          value={filter.type}
          onChange={(type) => change({ type })}
          options={[
            { value: '', label: 'All types' },
            { value: 'expense', label: 'Expense' },
            { value: 'income', label: 'Income' },
            { value: 'transfer', label: 'Transfer' },
          ]}
        />
        <Select
          label="Account"
          value={filter.account}
          onChange={(account) => change({ account })}
          options={[
            { value: '', label: 'All accounts' },
            ...data.accounts.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
        <Select
          label="Category"
          value={filter.category}
          onChange={(category) => change({ category })}
          options={[
            { value: '', label: 'All categories' },
            ...data.categories.map((c) => ({ value: c.id, label: c.name + ' (' + c.type + ')' })),
          ]}
        />
        <DateInputs value={filter} set={change} />
        <Select
          label="Sort by"
          value={filter.sort}
          onChange={(sort) => change({ sort })}
          options={['Newest first', 'Oldest first', 'Highest amount', 'Lowest amount']}
        />
      </div>
      {rows.length > 0 && (
        <label className="inline-actions my-4">
          <input
            type="checkbox"
            checked={rows.length === selected.length}
            onChange={(e) => check(e.target.checked ? rows.map((t) => t.id) : [])}
          />
          Select all results
        </label>
      )}
      <Entries
        rows={rows.slice(current * 30, current * 30 + 30)}
        selectable={{
          checked,
          toggle: (id) =>
            check(checked.includes(id) ? checked.filter((key) => key !== id) : [...checked, id]),
        }}
      />
      {!rows.length && !!data.transactions.length && (
        <p className="muted">Try changing the search or filters.</p>
      )}
      {!data.transactions.length && (
        <button
          className="link mx-auto"
          onClick={() => edit({ form: 'transaction', accountId: account || undefined })}
        >
          Add your first transaction
        </button>
      )}
      {last > 0 && (
        <div className="inline-actions justify-end">
          <button
            className="icon-btn"
            disabled={!current}
            aria-label="Previous"
            onClick={() => setPage(current - 1)}
          >
            <ChevronLeft />
          </button>
          {current + 1} / {last + 1}
          <button
            disabled={current === last}
            className="icon-btn"
            aria-label="Next"
            onClick={() => setPage(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </Panel>
  )
}
export function Entries({
  rows,
  selectable,
}: {
  rows: Entry[]
  selectable?: { checked: string[]; toggle: (id: string) => void }
}) {
  const { data, edit } = useTracker()
  const account = (id: string) => data.accounts.find((a) => a.id === id)?.name
  if (!rows.length)
    return (
      <Empty title="No transactions yet" icon={ReceiptText}>
        {!selectable && <p>Your recent activity will appear here.</p>}
      </Empty>
    )
  return (
    <div>
      {rows.map((t) => {
        const cat = data.categories.find((c) => c.id === t.categoryId)
        const title = t.description || cat?.name || 'Transfer'
        const principal = t.interestFor ? data.transactions.find((r) => r.id === t.interestFor) : t
        const debtId = principal?.toId
        const payment =
          debtId &&
          data.debts.some((d) => d.id === debtId) &&
          (principal.method === 'Debt payment' ||
            data.transactions.some((r) => r.interestFor === principal.id))
        const open = () =>
          edit(
            payment
              ? { form: 'payment', debtId, entryId: principal.id }
              : { form: 'transaction', entry: t },
          )
        return (
          <div key={t.id} className="row entry">
            {selectable && (
              <input
                type="checkbox"
                aria-label={'Select ' + title}
                checked={selectable.checked.includes(t.id)}
                onChange={() => selectable.toggle(t.id)}
              />
            )}
            {cat ? (
              <Mark item={cat} />
            ) : (
              <span className="mark">
                <ArrowLeftRight size={19} />
              </span>
            )}
            <button className="grow text-left min-w-0" onClick={open}>
              <strong className="truncate block">{title}</strong>
              <small>
                {t.description && cat ? cat.name + ' · ' : ''}
                {account(t.accountId)}
                {t.toId ? ' → ' + account(t.toId) : ''} ·{' '}
                {displayDate(t.date, selectable ? 'MMM d, yyyy · h:mm a' : 'MMM d')}
              </small>
            </button>
            <strong
              className={t.type === 'income' ? 'positive' : t.type === 'expense' ? 'negative' : ''}
            >
              {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}
              {money(t.amount)}
            </strong>
            {selectable && (
              <div className="actions">
                <Action title="Edit" icon={Pencil} onClick={open} />
                {!payment && (
                  <Action
                    title="Duplicate"
                    icon={Copy}
                    onClick={() => edit({ form: 'transaction', entry: t, copy: true })}
                  />
                )}
                <DeleteAction
                  title="Delete transaction?"
                  action="Delete transaction"
                  success="Transaction deleted"
                  onConfirm={(word) => remove('transactions', [t.id], word)}
                >
                  <p>
                    Delete <strong>{title}</strong> for {money(t.amount)} on {displayDate(t.date)}?{' '}
                    {payment && 'Linked principal and interest entries will be deleted together. '}
                    This cannot be undone.
                  </p>
                </DeleteAction>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
export function Accounts({ compact = false }: { compact?: boolean }) {
  const { data, edit, go, ask } = useTracker()
  const [deleting, setDeleting] = useState<{ account: Account; withPlan: boolean }>()
  const linked = new Set(data.debts.map((d) => d.id))
  const list = balances(data.accounts, data.transactions).filter(
    (a) => !linked.has(a.id) && (!compact || !a.archived),
  )
  return (
    <>
      {!compact && (
        <div className="inline-actions mb-5" data-tour="accounts-actions">
          <button className="btn primary" onClick={() => edit({ form: 'account' })}>
            <Plus />
            Add account
          </button>
          <button className="btn" onClick={() => edit({ form: 'transaction', kind: 'transfer' })}>
            <ArrowLeftRight />
            Transfer
          </button>
        </div>
      )}
      {list.map(({ balance, ...a }) => (
        <div className={compact ? 'row' : 'row account-row'} key={a.id}>
          <Mark item={a} />
          <button
            className="grow min-w-0 text-left hover:underline"
            title="View account history"
            onClick={() => go('Transactions', a.id)}
          >
            <strong>{a.name}</strong>
            {a.archived && ' (archived)'}
            {!compact && <small>Opening balance {money(a.opening)}</small>}
          </button>
          <strong>{money(balance)}</strong>
          {!compact && (
            <div className="actions">
              <Action
                icon={Pencil}
                title="Edit"
                onClick={() => edit({ form: 'account', item: a })}
              />
              <Action
                icon={a.archived ? ArchiveRestore : Archive}
                title={a.archived ? 'Unarchive' : 'Archive'}
                onClick={async () => {
                  if (!a.archived) {
                    const archive = await ask({
                      title: 'Archive ' + a.name + '?',
                      description:
                        'This hides the account from new transactions. Its balance and history stay in Saldo. You can unarchive it at any time.',
                      action: 'Archive account',
                    })
                    if (!archive) return
                  }
                  run(
                    () => setAccountArchived(a.id, !a.archived),
                    a.archived ? 'Account unarchived' : 'Account archived',
                  )
                }}
              />
              <Action
                icon={Trash2}
                title={'Delete account ' + a.name}
                onClick={() =>
                  setDeleting({ account: a, withPlan: data.debts.some((d) => d.id === a.id) })
                }
              />
            </div>
          )}
        </div>
      ))}
      {deleting && <DeleteAccount {...deleting} close={() => setDeleting(undefined)} />}
      {!list.length && <p className="muted">No active accounts.</p>}
    </>
  )
}
export function Categories() {
  const { data, edit } = useTracker()
  const [source, setSource] = useState<Category>()
  const [target, setTarget] = useState('')
  const inUse =
    source &&
    [data.transactions, data.budgets, data.recurringTransactions].some((rows) =>
      rows.some((r) => r.categoryId === source.id),
    )
  return (
    <div className="two-col">
      {(['expense', 'income'] as const).map((kind) => (
        <Panel
          key={kind}
          title={kind === 'expense' ? 'Expenses' : 'Income'}
          tour={kind === 'expense' ? 'categories' : undefined}
          action={
            <button className="link" onClick={() => edit({ form: 'category', kind })}>
              <Plus size={17} />
              Add category
            </button>
          }
        >
          {data.categories
            .filter((c) => c.type === kind)
            .map((c) => (
              <div className="row" key={c.id}>
                <Mark item={c} />
                <strong className="grow">{c.name}</strong>
                <Action
                  title="Edit"
                  icon={Pencil}
                  onClick={() => edit({ form: 'category', item: c, kind })}
                />
                <Action
                  title="Delete"
                  icon={Trash2}
                  onClick={() => {
                    setSource(c)
                    setTarget('')
                  }}
                />
              </div>
            ))}
        </Panel>
      ))}
      {source && (
        <DeleteConfirmation
          title={'Delete ' + source.name + '?'}
          close={() => setSource(undefined)}
          action={inUse ? 'Reassign and delete' : 'Delete category'}
          success={inUse ? 'Records reassigned and category deleted' : 'Category deleted'}
          disabled={inUse && !target}
          onConfirm={(word) =>
            inUse
              ? reassignCategory(source.id, target, word)
              : remove('categories', [source.id], word)
          }
        >
          {inUse ? (
            <>
              <p>
                This category is in use. Choose a replacement for its transactions, budgets and
                recurring bills. If the two categories have budgets for the same month, resolve
                those limits first.
              </p>
              <Select
                label="Replacement category"
                placeholder="Select replacement"
                value={target}
                onChange={setTarget}
                options={data.categories
                  .filter((c) => c.type === source.type && c.id !== source.id)
                  .map((c) => ({ value: c.id, label: c.name }))}
              />
            </>
          ) : (
            <p>This permanently deletes the category. This cannot be undone.</p>
          )}
        </DeleteConfirmation>
      )}
    </div>
  )
}
export function BudgetRow({ item: b, report = false }: { item: Budget; report?: boolean }) {
  const { data, edit } = useTracker()
  const { spent, percent, warning, remaining } = utilization(b, data.transactions)
  const c = data.categories.find((c) => c.id === b.categoryId)
  return (
    <div
      className="plan"
      data-level={percent >= 100 ? 'red' : percent >= 80 ? 'orange' : percent >= 50 ? 'yellow' : ''}
    >
      <div className="flex items-center gap-2">
        {c && <Mark item={c} />}
        <strong className="grow">
          {c?.name ?? 'Overall budget'}
          {report && ' · ' + b.month}
        </strong>
        {!report && (
          <>
            <Action
              title="Edit"
              icon={Pencil}
              onClick={() => edit({ form: 'budget', item: b, period: b.month })}
            />
            <DeleteAction
              title="Delete budget?"
              action="Delete budget"
              success="Budget deleted"
              onConfirm={(word) => remove('budgets', [b.id], word)}
            >
              <p>
                The {c?.name ?? 'overall'} limit of {money(b.limit)} for{' '}
                {format(parseISO(b.month), 'MMMM yyyy')} will be removed. Your transactions will
                stay in place.
              </p>
            </DeleteAction>
          </>
        )}
      </div>
      <Meter percent={percent} />
      <div className="between">
        <span>
          {money(spent)} of {money(b.limit)} spent
        </span>
        <strong>
          {percent}% {warning && ' · ' + warning}
        </strong>
      </div>
      <small>{money(remaining)} remaining</small>
    </div>
  )
}
export function Budgets() {
  const { data, edit } = useTracker()
  const [period, set] = useState(month())
  const list = data.budgets
    .filter((b) => b.month === period)
    .sort((a, b) => Number(!!a.categoryId) - Number(!!b.categoryId))
  const shift = (n: number) => set(month(addMonths(parseISO(period), n)))
  return (
    <Panel
      title="Monthly limits"
      tour="budgets"
      action={
        <button className="btn primary" data-tour="add-budget" onClick={() => edit({ form: 'budget', period })}>
          <Plus />
          Add budget
        </button>
      }
    >
      <div className="inline-actions mb-3">
        <Action title="Previous month" icon={ChevronLeft} onClick={() => shift(-1)} />
        <DatePicker mode="month" label="Budget month" value={period} onChange={set} />
        <Action title="Next month" icon={ChevronRight} onClick={() => shift(1)} />
      </div>
      {list.map((b) => (
        <BudgetRow key={b.id} item={b} />
      ))}
      {!list.length && (
        <Empty icon={ChartPie} title={'No limits for ' + format(parseISO(period), 'MMMM yyyy')}>
          Add an overall limit or choose a spending category.
        </Empty>
      )}
    </Panel>
  )
}
export function GoalRow({ item: g, compact }: { item: Goal; compact: boolean }) {
  const { edit } = useTracker()
  const total = saved(g)
  const percent = Math.floor((total * 100) / g.target)
  return (
    <div className="plan">
      <div className="flex items-center gap-2">
        <strong className="grow">{g.name}</strong>
        {!compact && (
          <>
            <Action title="Edit" icon={Pencil} onClick={() => edit({ form: 'goal', item: g })} />
            <DeleteAction
              title="Delete savings goal?"
              action="Delete goal"
              success="Savings goal deleted"
              onConfirm={(word) => remove('savingsGoals', [g.id], word)}
            >
              <p>
                This deletes <strong>{g.name}</strong> and all its allocations. Account balances
                will stay the same.
              </p>
            </DeleteAction>
          </>
        )}
      </div>
      <Meter percent={percent} />
      <div className="between">
        <span>
          {money(total)} of {money(g.target)}
        </span>
        <strong>{percent}%</strong>
      </div>
      <small>Target date {displayDate(g.date)}</small>
      {!compact && (
        <div className="inline-actions mt-3">
          <button
            className="btn"
            onClick={() => edit({ form: 'allocate', item: g, withdraw: false })}
          >
            Add savings
          </button>
          <button
            className="btn"
            disabled={!total}
            onClick={() => edit({ form: 'allocate', item: g, withdraw: true })}
          >
            Withdraw
          </button>
        </div>
      )}
    </div>
  )
}
export function Goals({ compact = false }: { compact?: boolean }) {
  const { data, edit } = useTracker()
  const add = (
    <button className="link" onClick={() => edit({ form: 'goal' })}>
      <Plus size={16} />
      Add goal
    </button>
  )
  return (
    <>
      {!compact && !!data.savingsGoals.length && add}
      {data.savingsGoals.map((g) => (
        <GoalRow key={g.id} item={g} compact={compact} />
      ))}
      {!data.savingsGoals.length && (
        <Empty title="No savings goals yet" icon={Target}>
          {add}
        </Empty>
      )}
    </>
  )
}
export function Bills({ compact = false }: { compact?: boolean }) {
  const { data, edit, today } = useTracker()
  const add = (
    <button className="link" onClick={() => edit({ form: 'bill' })}>
      <Plus size={16} />
      Add bill
    </button>
  )
  return (
    <>
      {!compact && !!data.recurringTransactions.length && add}
      {data.recurringTransactions
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((b) => (
          <div className="row" key={b.id}>
            <Mark item={data.categories.find((c) => c.id === b.categoryId)!} />
            <div className="grow">
              <strong>{b.name}</strong>
              <small className={b.date < today ? 'danger' : ''}>
                {b.date < today ? 'Overdue · ' : ''}
                {displayDate(b.date)} · {b.interval}
              </small>
            </div>
            <strong>{money(b.amount)}</strong>
            {!compact && (
              <div className="actions">
                <button className="link" onClick={() => edit({ form: 'transaction', bill: b })}>
                  Record payment
                  <ArrowRight size={15} />
                </button>
                <Action
                  title="Edit"
                  icon={Pencil}
                  onClick={() => edit({ form: 'bill', item: b })}
                />
                <DeleteAction
                  title="Delete recurring bill?"
                  action="Delete bill"
                  success="Recurring bill deleted"
                  onConfirm={(word) => remove('recurringTransactions', [b.id], word)}
                >
                  <p>
                    This stops future reminders for <strong>{b.name}</strong>. Previously recorded
                    payments will stay in your history.
                  </p>
                </DeleteAction>
              </div>
            )}
          </div>
        ))}
      {!data.recurringTransactions.length && (
        <Empty title="No recurring bills" icon={CalendarClock}>
          {add}
        </Empty>
      )}
    </>
  )
}
