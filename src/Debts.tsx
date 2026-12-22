import { useState } from 'react'
import {
  ArrowRight,
  CalendarClock,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronRight,
  HandCoins,
  History,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { Action, Empty, Mark, Meter, Modal, Panel, useTracker } from './ui'
import { DeleteAction, DeleteConfirmation } from './DeleteConfirmation'
import { debtOverview, dueLabel, forecast, stopTracking, type Plan } from './debt'
import { balances, displayDate, money } from './finance'
import { accountUsage, remove } from './db'
import { DeleteAccount } from './DeleteAccount'
import { Notice } from './Feedback'

type Overview = ReturnType<typeof debtOverview>

function Status({ plan }: { plan: Plan }) {
  const tone = !plan.remaining
    ? 'paid'
    : plan.days === null || plan.days < 0
      ? 'late'
      : plan.days <= 7
        ? 'soon'
        : ''
  return (
    <span className={'debt-status ' + tone}>
      {!plan.remaining && <CheckCircle2 size={14} />}
      {dueLabel(plan)}
    </span>
  )
}

export function DebtSummary({
  summary,
  hidden = false,
  dashboard = false,
}: {
  summary: Overview
  hidden?: boolean
  dashboard?: boolean
}) {
  const { go, edit } = useTracker()
  const next = summary.plans.find((p) => p.remaining)
  const more = summary.upcoming.length - 1
  return (
    <section className="debt-summary panel" aria-label="Debt overview" data-tour="debt-summary">
      <div>
        <span className="mark peach">
          <HandCoins size={20} />
        </span>
        <div>
          <small>Total debt</small>
          <strong>{hidden ? '••••••' : money(summary.total)}</strong>
        </div>
      </div>
      <div>
        <span className="mark mint">
          <ChartNoAxesCombined size={20} />
        </span>
        <div>
          <small>Net worth</small>
          <strong>{hidden ? '••••••' : money(summary.netWorth)}</strong>
        </div>
      </div>
      {next ? (
        <div className="debt-next">
          <div>
            <small>Next payment{next.due ? ' · ' + displayDate(next.due) : ''}</small>
            <strong>
              {next.account.name} {hidden ? '' : '· ' + money(next.dueAmount)}
            </strong>
          </div>
          <Status plan={next} />
          {more > 0 && <small>+{more} more due soon or overdue</small>}
        </div>
      ) : (
        <div className="debt-next muted">
          {summary.plans.length
            ? 'All tracked debts paid off'
            : 'Track cards, loans and installments'}
        </div>
      )}
      {dashboard && (
        <button className="link" onClick={() => go('Debts & Loans')}>
          View debts <ArrowRight size={16} />
        </button>
      )}
      {!dashboard && (
        <button className="btn primary mobile-debt-add" onClick={() => edit({ form: 'debt' })}>
          <Plus />
          Add debt
        </button>
      )}
    </section>
  )
}

export function DebtReminders() {
  const { data, today, edit } = useTracker()
  const { plans } = debtOverview(data, today)
  const outstanding = plans.filter((plan) => plan.remaining > 0)
  if (!outstanding.length) return null
  return (
    <Panel title="Debt payments">
      {outstanding.map((plan) => (
        <div className="row debt-reminder" key={plan.debt.id}>
          <Mark item={plan.account} />
          <div className="grow">
            <strong>{plan.account.name}</strong>
            <small>{plan.due ? displayDate(plan.due) : 'No due date'}</small>
            <Status plan={plan} />
          </div>
          <strong>{money(plan.dueAmount)}</strong>
          <button className="link" onClick={() => edit({ form: 'payment', debtId: plan.debt.id })}>
            Record payment
            <ArrowRight size={15} />
          </button>
        </div>
      ))}
    </Panel>
  )
}

function Schedule({ plan }: { plan: Plan }) {
  const { rows, paidOff } = forecast(plan)
  const [limit, setLimit] = useState(12)
  return (
    <div className="debt-details">
      <p className="muted">
        Estimates use the annual rate divided by 12. Payments cover the oldest installment first.
        Charges included in a partial payment reduce that month’s estimated interest. Saldo never
        posts interest or sends payments automatically.
      </p>
      {!paidOff && (
        <Notice>
          {rows.length < 600
            ? 'The payment does not cover projected interest. Check the rate and monthly amount.'
            : 'Showing up to 50 years of estimated payments.'}
        </Notice>
      )}
      {paidOff && (
        <p className="mt-3">
          Estimated payoff <strong>{displayDate(rows[rows.length - 1].date, 'MMMM yyyy')}</strong> ·{' '}
          {rows.length} {rows.length === 1 ? 'payment' : 'payments'} left
        </p>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Due date</th>
              <th>Payment</th>
              <th>Est. interest</th>
              <th>Balance</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((row) => (
              <tr key={row.date}>
                <td>{displayDate(row.date)}</td>
                <td>{money(row.payment)}</td>
                <td>{money(row.interest)}</td>
                <td>{money(row.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit < rows.length && (
        <button className="link mt-3" onClick={() => setLimit(limit + 12)}>
          Show more dates
        </button>
      )}
    </div>
  )
}
function PaymentHistory({ plan }: { plan: Plan }) {
  const { data, edit } = useTracker()
  return (
    <div className="debt-details">
      {!plan.history.length && <p className="muted">No payments recorded yet.</p>}
      {plan.history.map(({ entry, charge, total, inSchedule }) => (
        <div key={entry.id} className="row">
          <div className="grow">
            <strong>
              {displayDate(entry.date)} ·{' '}
              {data.accounts.find((a) => a.id === entry.accountId)?.name}
            </strong>
            <small>
              {money(entry.amount)} principal
              {charge ? ' · ' + money(charge.amount) + ' interest & fees' : ''}
              {!inSchedule ? ' · Before current schedule' : ''}
            </small>
          </div>
          <strong>{money(total)}</strong>
          <div className="actions">
            <Action
              title="Edit payment"
              icon={Pencil}
              onClick={() =>
                edit(
                  entry.method === 'Debt payment' || charge
                    ? { form: 'payment', entryId: entry.id, debtId: plan.debt.id }
                    : { form: 'transaction', entry },
                )
              }
            />
            <DeleteAction
              label="Delete payment"
              title="Delete payment?"
              action="Delete payment"
              success="Payment deleted"
              onConfirm={(word) => remove('transactions', [entry.id], word)}
            >
              <p>
                Deleting the {money(total)} payment to <strong>{plan.account.name}</strong> on{' '}
                {displayDate(entry.date)} also removes any linked interest and updates both balances
                and the payment schedule.
              </p>
            </DeleteAction>
          </div>
        </div>
      ))}
    </div>
  )
}

function DebtRow({ plan }: { plan: Plan }) {
  const { account, debt, remaining, due, progress, paid } = plan
  const { data, edit, go } = useTracker()
  const [tab, setTab] = useState<'history' | 'schedule'>()
  const [removing, setRemoving] = useState<'choose' | 'plan' | 'account'>()
  const usage = removing && accountUsage(data, debt.id)
  const canDelete = usage && !usage.transactions && !usage.bills
  const close = () => setRemoving(undefined)
  return (
    <article className="debt-row">
      <div className="between">
        <div className="inline-actions">
          <Mark item={account} />
          <div>
            <h3>{account.name}</h3>
            <small>
              {debt.kind} · {debt.annualRate / 100}% annual interest
            </small>
          </div>
        </div>
        <div className="inline-actions">
          <Status plan={plan} />
          <Action
            title="Edit debt"
            icon={Pencil}
            onClick={() => edit({ form: 'debt', item: debt })}
          />
          <Action title="Remove debt" icon={Trash2} onClick={() => setRemoving('choose')} />
        </div>
      </div>
      <div className="debt-numbers">
        <div>
          <small>Outstanding</small>
          <strong>{money(remaining)}</strong>
        </div>
        <div>
          <small>Monthly payment</small>
          <strong>{money(debt.monthly)}</strong>
        </div>
        <div>
          <small>{due ? 'Due ' + displayDate(due) : 'Next payment'}</small>
          <strong>{due ? money(plan.dueAmount) : '—'}</strong>
        </div>
        {!!remaining && (
          <button
            className="btn primary"
            onClick={() => edit({ form: 'payment', debtId: debt.id })}
          >
            Record payment
          </button>
        )}
      </div>
      <Meter percent={progress} />
      <div className="between muted">
        <span>{money(paid)} principal paid</span>
        <strong>{progress}% repaid</strong>
      </div>
      <div className="debt-actions inline-actions">
        <button
          className="link"
          aria-expanded={tab === 'history'}
          onClick={() => setTab(tab === 'history' ? undefined : 'history')}
        >
          <History size={16} />
          Payment history ({plan.history.length})<ChevronRight size={14} />
        </button>
        {!!remaining && (
          <button
            className="link"
            aria-expanded={tab === 'schedule'}
            onClick={() => setTab(tab === 'schedule' ? undefined : 'schedule')}
          >
            <CalendarClock size={16} />
            Payment schedule
            <ChevronRight size={14} />
          </button>
        )}
        <button className="link" onClick={() => go('Transactions', account.id)}>
          Account activity <ArrowRight size={14} />
        </button>
      </div>
      {tab === 'history' && <PaymentHistory plan={plan} />}
      {tab === 'schedule' && remaining > 0 && <Schedule plan={plan} />}
      {removing === 'account' && <DeleteAccount account={account} withPlan close={close} />}
      {(removing === 'plan' || (removing === 'choose' && !canDelete)) && (
        <DeleteConfirmation
          title={'Remove the plan for ' + account.name + '?'}
          action="Remove plan only"
          success="Repayment plan removed"
          close={close}
          onConfirm={(word) => stopTracking(debt.id, word)}
        >
          <p>
            This stops reminders and keeps the account, its balance and all transactions. Payments
            and interest will become separate entries.
          </p>
        </DeleteConfirmation>
      )}
      {removing === 'choose' && canDelete && (
        <Modal title={'Remove ' + account.name + '?'} close={close}>
          <p>
            Removing the plan stops reminders. This account has no activity, so you can keep it or
            delete it along with its opening balance.
          </p>
          <div className="inline-actions">
            <button className="btn" onClick={close}>
              Cancel
            </button>
            <button className="btn" onClick={() => setRemoving('plan')}>
              Remove plan only
            </button>
            <button className="btn" onClick={() => setRemoving('account')}>
              Delete plan and account
            </button>
          </div>
        </Modal>
      )}
    </article>
  )
}

export function Debts() {
  const { data, edit, today } = useTracker()
  const summary = debtOverview(data, today)
  const available = balances(data.accounts, data.transactions).filter(
    (a) => a.balance < 0 && !data.debts.some((d) => d.id === a.id),
  )
  return (
    <div className="stack">
      <DebtSummary summary={summary} />
      <Panel title="Repayment plans" tour="debts">
        {summary.plans.map((plan) => (
          <DebtRow key={plan.debt.id} plan={plan} />
        ))}
        {!summary.plans.length && (
          <Empty icon={HandCoins} title="No debts tracked yet">
            <p>Add what you currently owe and the next payment date.</p>
            <button className="link" onClick={() => edit({ form: 'debt' })}>
              <Plus size={16} />
              Create your first plan
            </button>
          </Empty>
        )}
      </Panel>
      {!!available.length && (
        <Panel title="Unlinked negative balances">
          <p className="muted">
            These accounts already affect net worth. Link a debt to include it in total debt without
            entering the balance again.
          </p>
          {available.map((a) => (
            <div className="row" key={a.id}>
              <Mark item={a} />
              <strong className="grow">{a.name}</strong>
              {money(a.balance)}
              <button className="link" onClick={() => edit({ form: 'debt', link: a.id })}>
                Link debt <ArrowRight size={14} />
              </button>
            </div>
          ))}
        </Panel>
      )}
      <p className="muted">
        For card purchases, select the card as your expense account. Incoming transfers count as
        repayments. Use Record payment for a breakdown of principal and interest.
      </p>
    </div>
  )
}
