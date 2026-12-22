import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'
import { useTracker, type Page } from './ui'

type Placement = 'top' | 'bottom' | 'left' | 'right'
type Box = { top: number; left: number; right: number; bottom: number }
type Step = {
  page: Page
  target: string
  title: string
  body: ReactNode
  placement?: Placement
}

const steps: Step[] = [
  {
    page: 'Dashboard',
    target: '[data-tour="nav"]',
    placement: 'right',
    title: 'Welcome to Saldo',
    body: (
      <>
        <p>
          This walkthrough tours every part of Saldo in a few minutes. Use <strong>Next</strong> and{' '}
          <strong>Back</strong> to move through it, and press <strong>Esc</strong> or the close
          button to stop at any time.
        </p>
        <p>
          Saldo is local-first—your records stay in this browser. Use the navigation to switch
          pages. On a phone, the planning and settings pages live under <strong>More</strong>.
        </p>
      </>
    ),
  },
  {
    page: 'Dashboard',
    target: '[data-tour="balance"]',
    placement: 'bottom',
    title: 'Your total balance',
    body: (
      <>
        <p>
          Your total balance combines every active account. Use the eye button to hide or show
          amounts on the screen.
        </p>
        <p>
          <strong>Add income</strong> and <strong>Add expense</strong> open a new transaction with
          the type already selected.
        </p>
      </>
    ),
  },
  {
    page: 'Dashboard',
    target: '.header-actions .range',
    placement: 'bottom',
    title: 'Pick a date range',
    body: (
      <p>
        The date filter in the header scopes the Dashboard and Reports. Choose a preset like{' '}
        <strong>This month</strong>, or pick a custom range to focus on any period.
      </p>
    ),
  },
  {
    page: 'Dashboard',
    target: '[data-tour="stats"]',
    placement: 'bottom',
    title: 'Income, expenses and savings',
    body: (
      <p>
        These four cards summarize income, expenses, net cash flow and monthly savings for your
        selected range. Monthly savings and the budget below use the last month of the range.
      </p>
    ),
  },
  {
    page: 'Dashboard',
    target: '.cash-chart',
    placement: 'bottom',
    title: 'Cash flow and budget gauge',
    body: (
      <>
        <p>
          The cash flow chart compares income and expenses over time. Change its view — including{' '}
          <strong>Monthly spending</strong> for the last 12 months — from the menu in its corner.
        </p>
        <p>
          The monthly budget gauge beside it tracks your overall limit, with warnings at 50, 80 and
          100 percent.
        </p>
      </>
    ),
  },
  {
    page: 'Dashboard',
    target: '[data-tour="debt-summary"]',
    placement: 'bottom',
    title: 'Debt and net worth',
    body: (
      <p>
        See your total tracked debt, net worth across all accounts, and the next payment coming up.
        Net worth counts every account once, including any negative balances you have not linked to
        a debt yet.
      </p>
    ),
  },
  {
    page: 'Dashboard',
    target: '[data-tour="dashboard-lists"]',
    placement: 'bottom',
    title: 'Quick snapshots',
    body: (
      <p>
        Recent transactions and account balances sit here for a quick check. Below them you will
        find category and account breakdowns, plus upcoming bills and savings goals.
      </p>
    ),
  },
  {
    page: 'Dashboard',
    target: '[data-tour="add"]',
    placement: 'bottom',
    title: 'Add a transaction from anywhere',
    body: (
      <p>
        Use <strong>Add transaction</strong> in the header — or the center <strong>+</strong> button
        on a phone — to log an expense, income, or transfer. Add categories, notes, tags, and an
        optional receipt image. If an entry looks like a duplicate, Saldo asks before saving.
      </p>
    ),
  },
  {
    page: 'Transactions',
    target: '[data-tour="tx-filters"]',
    placement: 'bottom',
    title: 'Find any transaction',
    body: (
      <p>
        Search or filter by type, account, category, and date range, then sort by date or amount.
        The list updates as you type.
      </p>
    ),
  },
  {
    page: 'Transactions',
    target: '.entry, main .empty',
    placement: 'bottom',
    title: 'Edit, duplicate or delete',
    body: (
      <p>
        Each entry has a pencil to edit, a copy icon to duplicate, and a trash icon to delete.
        Select entries — or <strong>Select all results</strong> — for bulk deletion. Deletions ask
        you to type <strong>delete</strong> to confirm, and receipts open when you edit an entry.
      </p>
    ),
  },
  {
    page: 'Accounts',
    target: '[data-tour="accounts-actions"]',
    placement: 'bottom',
    title: 'Accounts and transfers',
    body: (
      <p>
        Add accounts for cash, banks, cards, or e-wallets, and set each opening balance. Use{' '}
        <strong>Transfer</strong> to move money between accounts without counting it as income or
        spending.
      </p>
    ),
  },
  {
    page: 'Accounts',
    target: '.account-row',
    placement: 'bottom',
    title: 'Account history and archiving',
    body: (
      <p>
        Select an account name to see its transactions. Edit details with the pencil, archive an
        account to hide it from new transactions while keeping its history and balance, or delete
        it with confirmation. Accounts still used by records must be archived or emptied first.
      </p>
    ),
  },
  {
    page: 'Budgets',
    target: '[data-tour="budgets"]',
    placement: 'bottom',
    title: 'Monthly budgets',
    body: (
      <p>
        Each month has its own limits. Switch months with the arrows or calendar, then choose{' '}
        <strong>Add budget</strong> for an overall limit or a specific category. Progress bars warn
        you as spending reaches 50, 80 and 100 percent.
      </p>
    ),
  },
  {
    page: 'Categories',
    target: '[data-tour="categories"]',
    placement: 'bottom',
    title: 'Expense and income categories',
    body: (
      <p>
        Organize spending and income with your own categories. Change names, colors, and icons as
        you like. Deleting a category that is in use asks you to pick a replacement first, so
        transactions, budgets, and recurring bills keep their history.
      </p>
    ),
  },
  {
    page: 'Savings goals',
    target: '[data-tour="goals"]',
    placement: 'bottom',
    title: 'Savings goals',
    body: (
      <p>
        Create a goal with a target amount and date, then use <strong>Add savings</strong> or{' '}
        <strong>Withdraw</strong> as you set money aside. Goal money is tracked separately from
        account balances and does not post a transaction. Each goal shows its progress and target
        date.
      </p>
    ),
  },
  {
    page: 'Upcoming bills',
    target: '[data-tour="bills"]',
    placement: 'bottom',
    title: 'Recurring bills',
    body: (
      <>
        <p>
          Add bills that repeat weekly, monthly, or yearly. Choose <strong>Record payment</strong>{' '}
          to log the expense and advance the due date in one step; overdue bills are clearly
          marked.
        </p>
        <p>
          When you track a debt, its next payment reminders appear above this list. Saldo reminds
          you about payments but never pays them automatically.
        </p>
      </>
    ),
  },
  {
    page: 'Debts & Loans',
    target: '[data-tour="debt-summary"]',
    placement: 'bottom',
    title: 'Debt overview',
    body: (
      <p>
        This overview adds up your tracked debts and shows your net worth and next payment due. It
        uses the same summary you saw on the Dashboard.
      </p>
    ),
  },
  {
    page: 'Debts & Loans',
    target: '[data-tour="add"]',
    placement: 'bottom',
    title: 'Add or link a debt',
    body: (
      <p>
        Use <strong>Add debt</strong> for a credit card, personal loan, or installment plan. Enter
        the outstanding balance, annual interest rate, monthly payment, and next due date. If you
        already have an account with a negative balance, use <strong>Link debt</strong> in the
        list below instead.
      </p>
    ),
  },
  {
    page: 'Debts & Loans',
    target: '[data-tour="debts"]',
    placement: 'bottom',
    title: 'Repayment plans',
    body: (
      <>
        <p>
          Each plan shows its outstanding balance, monthly payment, next due date, and progress.
          Use <strong>Record payment</strong> to split a payment into principal, interest, and fees
          — interest and fees become an expense.
        </p>
        <p>
          Expand <strong>Payment history</strong> to correct a payment, or{' '}
          <strong>Payment schedule</strong> to see an estimated payoff. Saldo never contacts lenders
          or moves money — always check your statement.
        </p>
      </>
    ),
  },
  {
    page: 'Reports',
    target: '[data-tour="reports-toolbar"]',
    placement: 'bottom',
    title: 'Generate reports',
    body: (
      <p>
        Group entries by day, week, month, or year, filter by account, then export CSV or Excel, or
        print. The header date range scopes the report. Below you get a cash flow chart, period
        breakdown, category and budget performance, and every matching transaction. Exports contain
        report data only — use Export JSON in Settings for a full backup.
      </p>
    ),
  },
  {
    page: 'Guide',
    target: '.guide-toc',
    placement: 'right',
    title: 'Your reference guide',
    body: (
      <p>
        This <strong>Guide</strong> page stays available from the sidebar — or under{' '}
        <strong>More</strong> on a phone. Use these shortcuts to jump to any topic, or return here
        to restart the walkthrough whenever you want a refresher.
      </p>
    ),
  },
  {
    page: 'Settings',
    target: '[data-tour="backup-status"]',
    placement: 'bottom',
    title: 'Backup status',
    body: (
      <p>
        Saldo keeps records in this browser. Here you can see your backup folder, last successful
        backup, current filename, and any pending changes. With a backup folder chosen on desktop
        Chrome or Edge, Saldo writes one JSON file per day while it is open and permitted.
      </p>
    ),
  },
  {
    page: 'Settings',
    target: '[data-tour="manual-backup"]',
    placement: 'bottom',
    title: 'Export, import and restore',
    body: (
      <p>
        <strong>Export JSON</strong> saves a complete backup — keep it private and unencrypted.{' '}
        <strong>Import JSON</strong> previews a backup and lets you merge or replace all data;
        replacing requires typing <strong>delete</strong>, keeps a safety snapshot, and pauses
        automatic backups until you resume. Export before changing browsers or clearing data.
      </p>
    ),
  },
  {
    page: 'Settings',
    target: '[data-tour="reminder-actions"]',
    placement: 'bottom',
    title: 'Optional payment reminders',
    body: (
      <p>
        Choose which payments to watch and when to be reminded above, then{' '}
        <strong>Enable notifications</strong> and <strong>Send test</strong>. On an iPhone, add
        Saldo to your Home Screen first. Reminders need an internet connection and a Saldo copy
        deployed with reminder support. Keep <strong>Hide names and amounts</strong> on for
        lock-screen privacy.
      </p>
    ),
  },
  {
    page: 'Guide',
    target: '[data-tour="theme"]',
    placement: 'bottom',
    title: "You're all set",
    body: (
      <p>
        Switch between light and dark mode with this button anytime. Explore at your own pace —
        every page is one click away, and this Guide is here whenever you need a refresher. Keep
        backups safe, since your records live in this browser.
      </p>
    ),
  },
]

function visible(selector: string): HTMLElement | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden'
    )
      return el
  }
  return null
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

export function Walkthrough({ page, close }: { page: Page; close: () => void }) {
  const { go } = useTracker()
  const [index, setIndex] = useState(0)
  const step = steps[index]
  const targetRef = useRef<HTMLElement | null>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [tipPos, setTipPos] = useState<{ top: number; left: number }>({ top: 16, left: 16 })

  useEffect(() => {
    go(step.page)
  }, [go, step.page])

  const updateBox = useCallback(() => {
    const el = targetRef.current
    if (!el || !el.isConnected) {
      setBox(null)
      return
    }
    const r = el.getBoundingClientRect()
    const next = { top: r.top, left: r.left, right: r.right, bottom: r.bottom }
    setBox((prev) =>
      prev &&
      prev.top === next.top &&
      prev.left === next.left &&
      prev.right === next.right &&
      prev.bottom === next.bottom
        ? prev
        : next,
    )
  }, [])

  useEffect(() => {
    let cancelled = false
    let timer = 0
    let attempts = 0
    setBox(null)
    function find() {
      if (cancelled) return
      const el = visible(step.target)
      if (!el) {
        if (attempts++ < 100) timer = window.setTimeout(find, 50)
        else {
          targetRef.current = null
          setBox(null)
        }
        return
      }
      targetRef.current = el
      el.scrollIntoView({ block: 'center', inline: 'nearest' })
      updateBox()
      timer = window.setTimeout(() => {
        if (!cancelled) updateBox()
      }, 60)
    }
    find()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [index, page, step.target, updateBox])

  useEffect(() => {
    const update = () => updateBox()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [updateBox])

  useLayoutEffect(() => {
    const tip = tipRef.current
    if (!tip) return
    const tw = tip.offsetWidth
    const th = tip.offsetHeight
    const vw = window.innerWidth
    const vh = window.innerHeight
    const margin = 12
    const gap = 14
    if (!box) {
      setTipPos({
        top: clamp((vh - th) / 2, margin, vh - th - margin),
        left: clamp((vw - tw) / 2, margin, vw - tw - margin),
      })
      return
    }
    const sx = clamp(box.left - 7, 0, vw)
    const sy = clamp(box.top - 7, 0, vh)
    const ex = clamp(box.right + 7, 0, vw)
    const ey = clamp(box.bottom + 7, 0, vh)
    const fits: Record<Placement, boolean> = {
      top: sy - gap >= th,
      bottom: vh - ey - gap >= th,
      left: sx - gap >= tw,
      right: vw - ex - gap >= tw,
    }
    const order: Placement[] = step.placement
      ? [step.placement, 'bottom', 'top', 'right', 'left']
      : ex - sx > vw * 0.62
        ? ['bottom', 'top', 'left', 'right']
        : sx < vw * 0.3
          ? ['right', 'bottom', 'top', 'left']
          : ['bottom', 'right', 'top', 'left']
    const chosen = order.find((placement) => fits[placement])
    if (!chosen) {
      setTipPos({
        top: clamp((vh - th) / 2, margin, vh - th - margin),
        left: clamp((vw - tw) / 2, margin, vw - tw - margin),
      })
      return
    }
    let top = 0
    let left = 0
    if (chosen === 'top' || chosen === 'bottom') {
      left = (sx + ex) / 2 - tw / 2
      top = chosen === 'top' ? sy - gap - th : ey + gap
    } else {
      top = (sy + ey) / 2 - th / 2
      left = chosen === 'left' ? sx - gap - tw : ex + gap
    }
    setTipPos({
      top: clamp(top, margin, vh - th - margin),
      left: clamp(left, margin, vw - tw - margin),
    })
  }, [box, index, step.placement])

  useEffect(() => {
    const id = requestAnimationFrame(() => tipRef.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(id)
  }, [index])

  const next = useCallback(() => {
    if (index >= steps.length - 1) {
      close()
      return
    }
    setIndex(index + 1)
  }, [close, index])

  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
        return
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        next()
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        back()
        return
      }
      if (event.key !== 'Tab') return
      const card = tipRef.current
      if (!card) return
      const items = Array.from(
        card.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null)
      if (!items.length) {
        event.preventDefault()
        card.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || active === card || !card.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !card.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [back, close, next])

  const vw = window.innerWidth
  const vh = window.innerHeight
  const pad = 7
  const hole = box
    ? {
        sx: clamp(box.left - pad, 0, vw),
        sy: clamp(box.top - pad, 0, vh),
        ex: clamp(box.right + pad, 0, vw),
        ey: clamp(box.bottom + pad, 0, vh),
      }
    : null

  return (
    <div className="tour">
      {hole && hole.ex > hole.sx && hole.ey > hole.sy ? (
        <>
          <div className="tour-shade" style={{ top: 0, left: 0, right: 0, height: hole.sy }} />
          <div
            className="tour-shade"
            style={{ top: hole.ey, left: 0, right: 0, bottom: 0 }}
          />
          <div
            className="tour-shade"
            style={{
              top: hole.sy,
              left: 0,
              width: hole.sx,
              height: hole.ey - hole.sy,
            }}
          />
          <div
            className="tour-shade"
            style={{
              top: hole.sy,
              left: hole.ex,
              right: 0,
              height: hole.ey - hole.sy,
            }}
          />
          <div
            className="tour-ring"
            aria-hidden="true"
            style={{
              top: hole.sy,
              left: hole.sx,
              width: hole.ex - hole.sx,
              height: hole.ey - hole.sy,
            }}
          />
        </>
      ) : (
        <div className="tour-shade" style={{ inset: 0 }} />
      )}
      <div className="tour-blocker" aria-hidden="true" />
      <div
        ref={tipRef}
        className="tour-card"
        style={{ top: tipPos.top, left: tipPos.left }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
      >
        <div className="tour-top">
          <span className="tour-step-label">
            Step {index + 1} of {steps.length}
          </span>
          <button
            type="button"
            className="icon-btn tour-close"
            aria-label="Close walkthrough"
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
        <div className="tour-progress" aria-hidden="true">
          <i style={{ width: ((index + 1) / steps.length) * 100 + '%' }} />
        </div>
        <h2 id="tour-title">{step.title}</h2>
        <div id="tour-body" className="tour-copy">
          {step.body}
        </div>
        <div className="tour-footer">
          {index > 0 ? (
            <button type="button" className="btn" onClick={back}>
              <ArrowLeft size={16} />
              Back
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="btn primary" onClick={next}>
            {index === steps.length - 1 ? (
              <>
                <Check size={16} />
                Finish
              </>
            ) : (
              <>
                Next
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
