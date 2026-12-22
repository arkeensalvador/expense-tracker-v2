import { Component, useCallback, useState, useEffect, lazy, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  LayoutDashboard,
  ArrowLeftRight,
  Wallet,
  HandCoins,
  Tags,
  ChartPie,
  Target,
  CalendarClock,
  ChartColumn,
  BookOpen,
  Settings as Cog,
  Sun,
  Moon,
  Plus,
  Menu,
  ShieldCheck,
  Database,
  ChevronRight,
} from 'lucide-react'
import { Notice, Notifications, notify } from './Feedback'
import '@fontsource-variable/dm-sans/wght.css'
import './style.css'
import { day, type Data } from './model'
import { setup, save, snapshot, metadata } from './db'
import { monitor, supported } from './backup'
import { Tracker, Modal, Panel, useRange, useConfirmation, run, type Editor, type Page } from './ui'
import { Transactions, Accounts, Bills, Goals, Budgets, Categories } from './Records'
import { Debts, DebtReminders } from './Debts'
import { Forms } from './Forms'
import { Settings } from './Settings'
import { Guide } from './Guide'
import { Walkthrough } from './Walkthrough'
import { useReminders } from './push'

const Dashboard = lazy(() => import('./Dashboard').then((m) => ({ default: m.Dashboard })))
const Reports = lazy(() => import('./Reports').then((m) => ({ default: m.Reports })))
const nav = {
  Dashboard: LayoutDashboard,
  Transactions: ArrowLeftRight,
  Accounts: Wallet,
  Budgets: ChartPie,
  'Savings goals': Target,
  'Debts & Loans': HandCoins,
  'Upcoming bills': CalendarClock,
  Categories: Tags,
  Reports: ChartColumn,
  Guide: BookOpen,
  Settings: Cog,
}
const TOUR_KEY = 'saldo.walkthrough.seen'
function hasSeenTour() {
  try {
    return localStorage.getItem(TOUR_KEY) === '1'
  } catch {
    return true
  }
}
function markTourSeen() {
  try {
    localStorage.setItem(TOUR_KEY, '1')
  } catch {
    // Storage may be blocked in private windows; the Guide stays reachable from navigation.
  }
}
const pages = Object.keys(nav) as Page[]
const loading = (
  <div role="status" className="loading">
    Loading Saldo…
  </div>
)
function Workspace({ data }: { data: Data }) {
  const reminders = useReminders(data)
  const [page, setPage] = useState<Page>(() =>
    new URLSearchParams(location.search).get('view') === 'bills' ? 'Upcoming bills' : 'Dashboard',
  )
  const [account, setAccount] = useState('')
  const [editor, edit] = useState<Editor>()
  const [more, openMore] = useState(false)
  const [tour, setTour] = useState(() => !hasSeenTour())
  const [today, setDay] = useState(day())
  const { selected, picker } = useRange(today)
  const { ask, confirmation } = useConfirmation()
  const m = useLiveQuery(metadata)
  const dark = data.settings[0].theme === 'dark'
  const toggle = () =>
    run(() => save('settings', { id: 'preferences', theme: dark ? 'light' : 'dark' }))
  const go = useCallback((next: Page, id = '') => {
    setPage(next)
    setAccount(id)
    openMore(false)
    window.scrollTo(0, 0)
  }, [])
  const startTour = useCallback(() => setTour(true), [])
  const closeTour = useCallback(() => {
    markTourSeen()
    setTour(false)
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  useEffect(() => {
    void navigator.storage?.persist?.().catch(() => {})
    const url = new URL(location.href)
    if (url.searchParams.get('view') === 'bills') {
      url.searchParams.delete('view')
      history.replaceState(history.state, '', url)
    }
    const openBills = (event: MessageEvent) => {
      if (event.data?.type === 'open-bills') go('Upcoming bills')
    }
    navigator.serviceWorker?.addEventListener('message', openBills)
    const update = () => setDay(day())
    const timer = setInterval(update, 1000)
    document.addEventListener('visibilitychange', update)
    const stop = monitor(() => notify.error('Backup unavailable. Check your browser storage.'))
    return () => {
      stop()
      navigator.serviceWorker?.removeEventListener('message', openBills)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [go])
  function link(p: Page) {
    const Icon = nav[p]
    return (
      <button key={p} aria-current={page === p ? 'page' : undefined} onClick={() => go(p)}>
        <Icon />
        {p}
      </button>
    )
  }
  const logo = (
    <img
      className="brand"
      src={dark ? '/logo/saldo-logo-dark.svg' : '/logo/saldo-logo.svg'}
      alt="Saldo"
      width="204"
      height="64"
    />
  )
  const theme = (
    <button
      className="theme"
      data-tour="theme"
      title={dark ? 'Light mode' : 'Dark mode'}
      aria-label={dark ? 'Light mode' : 'Dark mode'}
      onClick={toggle}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  )
  const isDebtPage = page === 'Debts & Loans'
  const add = () =>
    isDebtPage
      ? edit({ form: 'debt' })
      : edit({ form: 'transaction', accountId: account || undefined })
  const enabled = m?.enabled && !m.paused && supported()
  return (
    <Tracker.Provider value={{ data, today, edit, go, ask }}>
      <aside>
        {logo}
        <nav data-tour="nav">
          {pages.slice(0, 3).map(link)}
          <hr />
          {pages.slice(3, -1).map(link)}
        </nav>
        <div className="sidebar-end">
          <button className="local" onClick={() => go('Settings')}>
            {enabled ? <ShieldCheck size={20} /> : <Database size={19} />}
            <div>
              <strong>Local storage</strong>
              <small>{enabled ? m?.status : 'Backup disabled'}</small>
            </div>
            <ChevronRight size={15} />
          </button>
          <nav>{link('Settings')}</nav>
        </div>
      </aside>
      <div className="mobile-header">
        {logo}
        {theme}
      </div>
      <main>
        <header>
          <h1>{page}</h1>
          <div className="header-actions">
            {(page === 'Dashboard' || page === 'Reports') && picker}
            {theme}
            <button className="btn primary add" data-tour="add" onClick={add}>
              <Plus />
              {isDebtPage ? 'Add debt' : 'Add transaction'}
            </button>
          </div>
        </header>
        <Suspense fallback={loading}>
          {page === 'Dashboard' && <Dashboard range={selected} />}
          {page === 'Transactions' && <Transactions key={account} account={account} />}
          {page === 'Accounts' && (
            <Panel title="Accounts and wallets" tour="accounts">
              <Accounts />
            </Panel>
          )}
          {isDebtPage && <Debts />}
          {page === 'Budgets' && <Budgets />}
          {page === 'Categories' && <Categories />}
          {page === 'Savings goals' && (
            <Panel title="Your goals" tour="goals">
              <Goals />
            </Panel>
          )}
          {page === 'Upcoming bills' && (
            <div className="stack">
              <DebtReminders />
              <Panel title="Recurring bills" tour="bills">
                <Bills />
              </Panel>
            </div>
          )}
          {page === 'Reports' && <Reports range={selected} />}
          {page === 'Guide' && <Guide onTour={startTour} />}
          {page === 'Settings' && <Settings reminders={reminders} />}
        </Suspense>
      </main>
      <nav className="bottom" data-tour="nav">
        {link('Dashboard')}
        {link('Transactions')}
        <button
          className="fab"
          data-tour="add"
          aria-label={isDebtPage ? 'Quick add debt' : 'Add transaction'}
          onClick={add}
        >
          <Plus />
        </button>
        {link('Accounts')}
        <button onClick={() => openMore(true)}>
          <Menu />
          More
        </button>
      </nav>
      {more && (
        <Modal title="More" close={() => openMore(false)}>
          <nav>{pages.slice(3).map(link)}</nav>
        </Modal>
      )}
      {editor && <Forms editor={editor} close={() => edit(undefined)} />}
      {tour && <Walkthrough page={page} close={closeTour} />}
      {confirmation}
      <Notifications dark={dark} />
    </Tracker.Provider>
  )
}
function App() {
  const data = useLiveQuery(snapshot)
  return data ? <Workspace data={data} /> : loading
}
const failure = (
  <div className="loading">
    <h1>Unable to open Saldo</h1>
    <Notice error>
      Check that browser storage is available, then reload. Your data has not been reset.
    </Notice>
    <button className="btn" onClick={() => location.reload()}>
      Reload
    </button>
  </div>
)
class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? failure : this.props.children
  }
}
const root = createRoot(document.getElementById('root')!)
root.render(loading)
setup()
  .then(() =>
    root.render(
      <Boundary>
        <App />
      </Boundary>,
    ),
  )
  .catch(() => root.render(failure))
