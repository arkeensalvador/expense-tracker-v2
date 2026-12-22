import { DatePicker } from './components/ui/date-picker'
import { Select } from './components/ui/select'
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  Utensils,
  ShoppingBasket,
  Car,
  Zap,
  ShoppingBag,
  Popcorn,
  HeartPulse,
  GraduationCap,
  House,
  Tv,
  Scissors,
  Shapes,
  Briefcase,
  Laptop,
  Wallet,
  Gift,
  Undo2,
  TrendingUp,
  Coffee,
  Plane,
  PawPrint,
  Smartphone,
  Landmark,
  PiggyBank,
  CreditCard,
  Banknote,
  Bike,
  Music,
  Dumbbell,
  Shirt,
  CalendarDays,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from './components/ui/dialog'
import { dates, periods, type Period, type Range } from './finance'
import {
  message,
  type Data,
  type Account,
  type Category,
  type Budget,
  type Goal,
  type Debt,
  type Kind,
  type Entry,
  type Bill,
} from './model'
import { notify } from './Feedback'

export const icons = {
  Utensils,
  ShoppingBasket,
  Car,
  Zap,
  ShoppingBag,
  Popcorn,
  HeartPulse,
  GraduationCap,
  House,
  Tv,
  Scissors,
  Shapes,
  Briefcase,
  Laptop,
  Wallet,
  Gift,
  Undo2,
  TrendingUp,
  Coffee,
  Plane,
  PawPrint,
  Smartphone,
  Landmark,
  PiggyBank,
  CreditCard,
  Banknote,
  Bike,
  Music,
  Dumbbell,
  Shirt,
}
export type Editor =
  | {
      form: 'transaction'
      kind?: Kind
      entry?: Entry
      copy?: boolean
      accountId?: string
      bill?: Bill
    }
  | { form: 'debt'; item?: Debt; link?: string }
  | { form: 'payment'; debtId: string; entryId?: string }
  | { form: 'account'; item?: Account }
  | { form: 'category'; item?: Category; kind: 'income' | 'expense' }
  | { form: 'budget'; item?: Budget; period: string }
  | { form: 'goal'; item?: Goal }
  | { form: 'allocate'; item: Goal; withdraw: boolean }
  | { form: 'bill'; item?: Bill }

export type Page =
  | 'Dashboard'
  | 'Transactions'
  | 'Accounts'
  | 'Categories'
  | 'Budgets'
  | 'Savings goals'
  | 'Debts & Loans'
  | 'Upcoming bills'
  | 'Reports'
  | 'Guide'
  | 'Settings'
export type Context = {
  data: Data
  today: string
  ask: (options: Confirmation) => Promise<boolean>
  edit: (value: Editor) => void
  go: (page: Page, account?: string) => void
}
export const Tracker = createContext<Context | null>(null)
export const useTracker = () => useContext(Tracker)!
export function Mark({ item }: { item: Pick<Account, 'color' | 'icon'> }) {
  const Icon = icons[item.icon]
  return (
    <span className="mark" style={{ color: item.color, backgroundColor: item.color + '19' }}>
      <Icon size={19} />
    </span>
  )
}
export function Modal({
  title,
  description,
  close,
  children,
}: {
  title: string
  description?: ReactNode
  close: () => void
  children: ReactNode
}) {
  const descriptionId = useId()
  const previousFocus = useRef<HTMLElement | null>(null)
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent
        className="modal"
        aria-describedby={description ? descriptionId : undefined}
        onOpenAutoFocus={() => {
          previousFocus.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null
        }}
        onCloseAutoFocus={(event) => {
          const trigger = previousFocus.current
          if (trigger?.isConnected && !trigger.closest('[aria-hidden="true"]')) {
            event.preventDefault()
            trigger.focus({ preventScroll: true })
          }
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        {description && <p id={descriptionId}>{description}</p>}
        {children}
      </DialogContent>
    </Dialog>
  )
}

type Confirmation = {
  title: string
  description: ReactNode
  action: string
}

export function useConfirmation() {
  const [request, setRequest] = useState<Confirmation>()
  const pending = useRef<((answer: boolean) => void) | null>(null)

  useEffect(
    () => () => {
      pending.current?.(false)
      pending.current = null
    },
    [],
  )

  function ask(options: Confirmation) {
    if (pending.current) return Promise.resolve(false)
    return new Promise<boolean>((resolve) => {
      pending.current = resolve
      setRequest(options)
    })
  }

  function answer(accepted: boolean) {
    pending.current?.(accepted)
    pending.current = null
    setRequest(undefined)
  }

  const confirmation = request && (
    <Modal title={request.title} description={request.description} close={() => answer(false)}>
      <div className="inline-actions justify-end">
        <button type="button" className="btn" onClick={() => answer(false)}>
          Cancel
        </button>
        <button type="button" className="btn primary" onClick={() => answer(true)}>
          {request.action}
        </button>
      </div>
    </Modal>
  )
  return { ask, confirmation }
}
export function Panel({
  title,
  action,
  children,
  className = '',
  tour,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  className?: string
  tour?: string
}) {
  return (
    <section className={'panel ' + className} data-tour={tour}>
      <div className="section-heading">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
export function LinkTo({ page, label = 'View all' }: { page: Page; label?: string }) {
  const { go } = useTracker()
  return (
    <button className="link" onClick={() => go(page)}>
      {label}
      <ArrowRight size={15} />
    </button>
  )
}
export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <span>
        <Icon size={24} strokeWidth={1.7} />
      </span>
      <strong>{title}</strong>
      {children}
    </div>
  )
}
export function Action({
  title,
  icon: Icon,
  onClick,
}: {
  title: string
  icon: LucideIcon
  onClick: () => void
}) {
  return (
    <button type="button" title={title} aria-label={title} className="icon-btn" onClick={onClick}>
      <Icon size={17} />
    </button>
  )
}
export function useRange(today: string) {
  const [period, setPeriod] = useState<Period>('This month')
  const [range, setRange] = useState<Range>({ from: today, to: today })
  const selected = dates(period, range, new Date(today + 'T12:00'))
  const picker = (
    <div className="range inline-actions">
      {period === 'Custom range' && <DateInputs value={range} set={setRange} required />}
      <Select
        label="Date range"
        variant="picker"
        icon={CalendarDays}
        value={period}
        onChange={(value) => setPeriod(value as Period)}
        options={periods}
      />
    </div>
  )
  return { selected, picker }
}
export function DateInputs({
  value,
  set,
  required = false,
}: {
  value: Range
  set: (r: Range) => void
  required?: boolean
}) {
  return (
    <div className="date-pair">
      <DatePicker
        label="From date"
        value={value.from}
        clearable={!required}
        onChange={(from) =>
          set({ ...value, from, to: value.to && from > value.to ? from : value.to })
        }
      />
      <span aria-hidden>–</span>
      <DatePicker
        label="To date"
        value={value.to}
        clearable={!required}
        onChange={(to) => set({ ...value, to, from: to && value.from > to ? to : value.from })}
      />
    </div>
  )
}
export async function run(job: () => Promise<unknown>, success?: string) {
  try {
    await job()
    if (success) notify.success(success)
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return
    notify.error(message(e))
  }
}
export function Meter({ percent }: { percent: number }) {
  return (
    <div
      className="meter"
      role="progressbar"
      aria-label="Progress"
      aria-valuenow={Math.min(percent, 100)}
    >
      <div style={{ width: Math.min(percent, 100) + '%' }} />
    </div>
  )
}
