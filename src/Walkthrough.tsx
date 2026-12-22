import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ArrowLeft, ArrowRight, Check, Wallet, X } from 'lucide-react'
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
    title: 'Find your way around',
    body: (
      <>
        <p>
          Use the navigation to switch between Dashboard, Transactions, Accounts, and the rest of
          Saldo. On a phone, the planning and settings pages live under <strong>More</strong>.
        </p>
        <p>
          Move through this tour with <strong>Next</strong> and <strong>Back</strong>; press{' '}
          <strong>Esc</strong> or the close button to leave at any time.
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
        Add accounts for cash, banks, or e-wallets, and set each opening balance. Use{' '}
        <strong>Transfer</strong> to move money between accounts without counting it as income or
        spending. Accounts linked to a debt stay under <strong>Debts &amp; Loans</strong>.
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

function boxOf(el: HTMLElement): Box {
  const r = el.getBoundingClientRect()
  const box = { top: r.top, left: r.left, right: r.right, bottom: r.bottom }
  if (el.matches('nav.bottom')) {
    const fab = el.querySelector<HTMLElement>('.fab')?.getBoundingClientRect()
    if (fab && fab.width > 0 && fab.height > 0) {
      box.top = Math.min(box.top, fab.top)
      box.left = Math.min(box.left, fab.left)
      box.right = Math.max(box.right, fab.right)
      box.bottom = Math.max(box.bottom, fab.bottom)
    }
  }
  return box
}

function isFixed(el: HTMLElement) {
  for (
    let node: HTMLElement | null = el;
    node && node !== document.body;
    node = node.parentElement
  ) {
    if (getComputedStyle(node).position === 'fixed') return true
  }
  return false
}

function bottomInset() {
  const nav = document.querySelector<HTMLElement>('nav.bottom')
  if (!nav) return 0
  const style = getComputedStyle(nav)
  const r = nav.getBoundingClientRect()
  const rawVh = window.innerHeight
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    r.width <= 0 ||
    r.height <= 0 ||
    r.top <= rawVh * 0.5 ||
    r.bottom < rawVh * 0.75
  )
    return 0
  const fab = nav.querySelector<HTMLElement>('.fab')
  const fabRect = fab?.getBoundingClientRect()
  const top = fabRect && fabRect.height > 0 ? Math.min(r.top, fabRect.top) : r.top
  return Math.max(0, rawVh - top)
}

function ensureVisible(el: HTMLElement, margin: number) {
  const r = el.getBoundingClientRect()
  const vh = window.innerHeight - bottomInset()
  let delta = 0
  if (r.top < margin) delta = r.top - margin
  else if (r.bottom > vh - margin) delta = r.bottom - (vh - margin)
  if (Math.abs(delta) > 0.5) window.scrollBy(0, delta)
}

function positionCard(
  r: Box,
  side: Placement,
  tw: number,
  th: number,
  vw: number,
  vh: number,
) {
  const margin = 12
  const gap = 14
  let top: number
  let left: number
  if (side === 'top' || side === 'bottom') {
    left = clamp((r.left + r.right) / 2 - tw / 2, margin, vw - tw - margin)
    top = side === 'top' ? r.top - gap - th : r.bottom + gap
  } else {
    top = clamp((r.top + r.bottom) / 2 - th / 2, margin, vh - th - margin)
    left = side === 'left' ? r.left - gap - tw : r.right + gap
  }
  return {
    top: clamp(top, margin, vh - th - margin),
    left: clamp(left, margin, vw - tw - margin),
  }
}

type Geo = {
  index: number
  box: Box | null
  top: number
  left: number
  side: Placement | 'center'
}

export function Walkthrough({ page, close }: { page: Page; close: () => void }) {
  const { go } = useTracker()
  const [started, setStarted] = useState(false)
  const [index, setIndex] = useState(0)
  const [geo, setGeo] = useState<Geo | null>(null)
  const step = steps[index]
  const targetRef = useRef<HTMLElement | null>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const welcomeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (started) go(step.page)
  }, [go, started, step.page])

  const place = useCallback(
    (el: HTMLElement) => {
      const card = tipRef.current
      if (!card) return
      const vw = window.innerWidth
      const vh = window.innerHeight - bottomInset()
      const tw = card.offsetWidth
      const th = card.offsetHeight
      const margin = 12
      const gap = 14
      const pref = step.placement
      const fixed = isFixed(el)
      const fitsSide = (r: Box, side: Placement) => {
        if (side === 'bottom') return r.bottom + gap + th <= vh - margin
        if (side === 'top') return r.top - gap - th >= margin
        if (side === 'right') return r.right + gap + tw <= vw - margin
        return r.left - gap - tw >= margin
      }
      const apply = (side: Placement, r: Box) => {
        const pos = positionCard(r, side, tw, th, vw, vh)
        setGeo({ index, box: r, side, ...pos })
      }
      if (pref === 'left' || pref === 'right') {
        if (!fixed) ensureVisible(el, margin)
        const r = boxOf(el)
        if (fitsSide(r, pref)) {
          apply(pref, r)
          return
        }
        const other: Placement = pref === 'right' ? 'left' : 'right'
        if (fitsSide(r, other)) {
          apply(other, r)
          return
        }
      }
      if (fixed) {
        const r = boxOf(el)
        const side: Placement = fitsSide(r, 'bottom')
          ? 'bottom'
          : fitsSide(r, 'top')
            ? 'top'
            : r.top > vh - r.bottom
              ? 'top'
              : 'bottom'
        apply(side, r)
        return
      }
      const r0 = boxOf(el)
      const targetH = r0.bottom - r0.top
      const preferred: Placement = pref === 'top' ? 'top' : 'bottom'
      const opposite: Placement = preferred === 'bottom' ? 'top' : 'bottom'
      if (targetH + th + gap + 2 * margin <= vh) {
        // Both the target and the card fit: scroll just enough to keep them apart.
        const minTop = preferred === 'top' ? margin + gap + th : margin
        const maxTop =
          preferred === 'top' ? vh - margin - targetH : vh - margin - th - gap - targetH
        const delta = r0.top - clamp(r0.top, minTop, maxTop)
        if (Math.abs(delta) > 0.5) window.scrollBy(0, delta)
        let r = boxOf(el)
        let side = preferred
        if (!fitsSide(r, side)) {
          const minOther = opposite === 'top' ? margin + gap + th : margin
          const maxOther =
            opposite === 'top' ? vh - margin - targetH : vh - margin - th - gap - targetH
          const shift = r.top - clamp(r.top, minOther, maxOther)
          if (Math.abs(shift) > 0.5) {
            window.scrollBy(0, shift)
            r = boxOf(el)
          }
          if (fitsSide(r, opposite)) side = opposite
        }
        apply(side, r)
        return
      }
      // Tall panels: show the top of the target above a card anchored near the bottom.
      const delta = r0.top - margin
      if (Math.abs(delta) > 0.5) window.scrollBy(0, delta)
      apply('bottom', boxOf(el))
    },
    [index, step.placement],
  )

  useEffect(() => {
    if (!started) return
    let cancelled = false
    let timer = 0
    let attempts = 0
    setGeo(null)
    targetRef.current = null
    function fallback() {
      const card = tipRef.current
      const w = card?.offsetWidth ?? 370
      const h = card?.offsetHeight ?? 300
      const vw = window.innerWidth
      const vh = window.innerHeight - bottomInset()
      setGeo({
        index,
        box: null,
        side: 'center',
        top: clamp((vh - h) / 2, 12, vh - h - 12),
        left: clamp((vw - w) / 2, 12, vw - w - 12),
      })
    }
    function search() {
      if (cancelled) return
      const el = visible(step.target)
      if (!el) {
        if (attempts++ < 100) timer = window.setTimeout(search, 50)
        else fallback()
        return
      }
      targetRef.current = el
      place(el)
    }
    search()
    const onResize = () => {
      if (targetRef.current?.isConnected) place(targetRef.current)
    }
    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [index, page, place, started, step.target])

  useEffect(() => {
    if (!started) return
    const refresh = () => {
      const el = targetRef.current
      const card = tipRef.current
      if (!el || !el.isConnected || !card) return
      setGeo((prev) => {
        if (!prev || !prev.box || prev.side === 'center' || prev.index !== index) return prev
        const r = boxOf(el)
        const pos = positionCard(
          r,
          prev.side,
          card.offsetWidth,
          card.offsetHeight,
          window.innerWidth,
          window.innerHeight - bottomInset(),
        )
        if (
          prev.box.top === r.top &&
          prev.box.left === r.left &&
          prev.box.right === r.right &&
          prev.box.bottom === r.bottom &&
          prev.top === pos.top &&
          prev.left === pos.left
        )
          return prev
        return { ...prev, box: r, ...pos }
      })
    }
    window.addEventListener('scroll', refresh, true)
    return () => window.removeEventListener('scroll', refresh, true)
  }, [index, started])

  const activeGeo = started && geo && geo.index === index ? geo : null
  const positioned = !!activeGeo

  useLayoutEffect(() => {
    if (!started) {
      welcomeRef.current?.focus({ preventScroll: true })
      return
    }
    if (!positioned) return
    tipRef.current?.focus({ preventScroll: true })
  }, [started, index, positioned])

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
        if (started) next()
        else setStarted(true)
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        if (started) back()
        return
      }
      if (event.key !== 'Tab') return
      const card = started ? tipRef.current : welcomeRef.current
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
  }, [back, close, next, started])

  const vw = window.innerWidth
  const vh = window.innerHeight
  const pad = 7
  const box = activeGeo?.box ?? null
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
      {started ? (
        <div
          ref={tipRef}
          className="tour-card"
          style={{
            top: activeGeo?.top ?? 16,
            left: activeGeo?.left ?? 16,
            visibility: activeGeo ? 'visible' : 'hidden',
          }}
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
      ) : (
        <div
          ref={welcomeRef}
          className="tour-card tour-welcome"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-welcome-title"
          aria-describedby="tour-welcome-body"
          tabIndex={-1}
        >
          <div className="tour-welcome-head">
            <span className="tour-welcome-mark" aria-hidden="true">
              <Wallet size={23} />
            </span>
            <div className="tour-welcome-title">
              <h2 id="tour-welcome-title">Welcome to Saldo</h2>
              <p className="tour-welcome-sub">Your private expense tracker for Philippine pesos</p>
            </div>
            <button
              type="button"
              className="icon-btn tour-close"
              aria-label="Close walkthrough"
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
          <div id="tour-welcome-body" className="tour-copy">
            <p>
              Saldo brings your accounts, expenses and income, budgets, savings goals, upcoming
              bills, debts, and reports into one calm place.
            </p>
            <p>
              Everything stays in this browser—there is no account or cloud sync—so keep regular
              backups to protect your records.
            </p>
          </div>
          <div className="tour-footer">
            <span className="tour-welcome-note">{steps.length} quick steps</span>
            <button type="button" className="btn primary" onClick={() => setStarted(true)}>
              Next
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
