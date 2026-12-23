import type { ReactNode } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  BookOpen,
  ChartColumn,
  ChartPie,
  Database,
  HandCoins,
  Play,
  Plus,
  ShieldCheck,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useTracker, type Page } from './ui'

type Contents = { id: string; title: string; icon: LucideIcon }

const contents: Contents[] = [
  { id: 'start', title: 'Quick start', icon: BookOpen },
  { id: 'accounts', title: 'Accounts', icon: Wallet },
  { id: 'transactions', title: 'Transactions', icon: ArrowLeftRight },
  { id: 'budgets', title: 'Budgets & categories', icon: ChartPie },
  { id: 'goals', title: 'Savings & bills', icon: Target },
  { id: 'debts', title: 'Debts & loans', icon: HandCoins },
  { id: 'reports', title: 'Dashboard & reports', icon: ChartColumn },
  { id: 'backup', title: 'Backup & restore', icon: Database },
  { id: 'reminders', title: 'Payment reminders', icon: Bell },
  { id: 'privacy', title: 'Privacy & tips', icon: ShieldCheck },
]

function jump(id: string) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document
    .getElementById('guide-' + id)
    ?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

function Section({
  id,
  title,
  icon: Icon,
  links = [],
  children,
}: {
  id: string
  title: string
  icon: LucideIcon
  links?: Page[]
  children: ReactNode
}) {
  const { go } = useTracker()
  return (
    <section
      className="panel guide-section"
      id={'guide-' + id}
      aria-labelledby={'guide-' + id + '-title'}
    >
      <div className="guide-heading">
        <span className="mark" aria-hidden>
          <Icon size={19} />
        </span>
        <h2 id={'guide-' + id + '-title'}>{title}</h2>
        {!!links.length && (
          <div className="guide-links">
            {links.map((page) => (
              <button key={page} className="link" onClick={() => go(page)}>
                Open {page}
                <ArrowRight size={14} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="guide-body">{children}</div>
    </section>
  )
}

export function Guide({ onTour }: { onTour: () => void }) {
  const { data, edit, go } = useTracker()
  const empty = !data.transactions.length
  return (
    <div className="guide">
      <div className="guide-layout">
        <div className="panel guide-toc" role="navigation" aria-label="Guide contents">
          <h2>On this page</h2>
          <ol>
            {contents.map(({ id, title, icon: Icon }) => (
              <li key={id}>
                <button type="button" onClick={() => jump(id)}>
                  <Icon size={16} aria-hidden />
                  {title}
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="guide-main">
          <section
            className="panel guide-hero"
            id="guide-start"
            aria-labelledby="guide-start-title"
          >
            <div className="guide-hero-copy">
              <h2 id="guide-start-title">
                {empty ? 'Set up Saldo in three steps' : 'Getting around Saldo'}
              </h2>
              <p>
                Saldo is a private expense tracker for Philippine pesos. Your records live in this
                browser—there is no account to create and no cloud sync. Start with the basics
                below, then dip into each section whenever you need it.
              </p>
              <div className="guide-hero-actions">
                <button className="btn guide-tour-start" onClick={onTour}>
                  <Play size={16} />
                  Start walkthrough
                </button>
                <span>Step-by-step tour of every page</span>
              </div>
            </div>
            <ol className="guide-steps">
              <li>
                <span className="guide-step-number" aria-hidden>
                  1
                </span>
                <div>
                  <strong>Add an account</strong>
                  <p>
                    Tell Saldo where your money lives—cash, a bank, or an e-wallet—and enter its
                    opening balance.
                  </p>
                  <button className="btn soft" onClick={() => edit({ form: 'account' })}>
                    <Plus size={16} />
                    Add account
                  </button>
                </div>
              </li>
              <li>
                <span className="guide-step-number" aria-hidden>
                  2
                </span>
                <div>
                  <strong>Record a transaction</strong>
                  <p>
                    Log an expense, income, or a transfer. Pick a category, add tags, or attach a
                    receipt photo.
                  </p>
                  <button className="btn soft" onClick={() => edit({ form: 'transaction' })}>
                    <Plus size={16} />
                    Add transaction
                  </button>
                </div>
              </li>
              <li>
                <span className="guide-step-number" aria-hidden>
                  3
                </span>
                <div>
                  <strong>Plan your month</strong>
                  <p>
                    Give each month a spending limit, then create savings goals and bill reminders
                    so nothing slips by.
                  </p>
                  <button className="btn soft" onClick={() => go('Budgets')}>
                    Open budgets
                    <ArrowRight size={16} />
                  </button>
                </div>
              </li>
            </ol>
          </section>

          <Section id="accounts" title="Accounts" icon={Wallet} links={['Accounts']}>
            <p>
              Every peso lives in an account: cash on hand, a bank account, a credit card, or an
              e-wallet. The balances of all active accounts add up to your total balance. Accounts
              linked to a tracked debt are managed from Debts &amp; Loans instead.
            </p>
            <ul className="guide-list">
              <li>
                <strong>Add or edit an account</strong> from the Accounts page. Choose a name, icon,
                color, and opening balance—the amount already in that account today.
              </li>
              <li>
                <strong>See an account's history</strong> by selecting its name in Accounts or on
                the Dashboard. It opens Transactions filtered to that account.
              </li>
              <li>
                <strong>Move money between accounts</strong> with a transfer from Accounts or Add
                transaction. Transfers do not count as income or spending.
              </li>
              <li>
                <strong>Archive instead of delete</strong> when you stop using an account. Archived
                accounts are hidden from new transactions but stay in your history and total
                balance. Unarchive them at any time.
              </li>
              <li>
                <strong>Deleting is permanent.</strong> You will type <code>delete</code> to
                confirm. An account still used by transactions, transfers, or recurring bills
                cannot be deleted until those records are moved.
              </li>
            </ul>
          </Section>

          <Section
            id="transactions"
            title="Transactions"
            icon={ArrowLeftRight}
            links={['Transactions']}
          >
            <p>
              Use <strong>Add transaction</strong> in the header, or the center <strong>+</strong>{' '}
              button on a phone, to record money going out, money coming in, or a transfer.
            </p>
            <ul className="guide-list">
              <li>
                <strong>Expense</strong> lowers the chosen account. <strong>Income</strong> adds to
                it. <strong>Transfer</strong> moves money between two of your accounts.
              </li>
              <li>
                For expenses, the account type suggests a payment method. Change it if needed.
                Credit cards can pay for expenses or receive transfers. Use{' '}
                <strong>Record payment</strong> in Debts &amp; Loans for loans and installment plans.
              </li>
              <li>
                Add a category, note, comma-separated tags, and an optional JPEG,
                PNG, or WebP receipt up to 5 MiB.
              </li>
              <li>
                If the type, accounts, category, amount, and minute match an existing entry, Saldo
                asks before saving a possible duplicate.
              </li>
              <li>
                Search and filter by type, account, category, date range, and sort order. Use{' '}
                <strong>Select all results</strong> to bulk-delete every matching page—one{' '}
                <code>delete</code> confirmation covers them all.
              </li>
              <li>
                Use the pencil icon to inspect a receipt or edit details, the copy icon to duplicate
                an entry, and the trash icon to delete it. Deleting a debt payment also removes its
                linked interest entry.
              </li>
            </ul>
          </Section>

          <Section
            id="budgets"
            title="Budgets & categories"
            icon={ChartPie}
            links={['Budgets', 'Categories']}
          >
            <p>
              Budgets are monthly. Set an overall spending limit, limits for individual categories,
              or both. Each month keeps its own limits, so use the arrows or calendar to move
              between months.
            </p>
            <ul className="guide-list">
              <li>
                The Dashboard gauge uses your overall limit. Spending warnings appear as you reach
                50%, 80%, and 100% of a limit.
              </li>
              <li>
                <strong>Categories</strong> organize expenses and income. You can change a
                category's name, color, and icon at any time.
              </li>
              <li>
                Deleting a category that is in use asks you to choose a replacement first, so
                transactions, budgets, and recurring bills keep their history. If both categories
                have a budget for the same month, merge or remove one limit first.
              </li>
            </ul>
          </Section>

          <Section
            id="goals"
            title="Savings goals & upcoming bills"
            icon={Target}
            links={['Savings goals', 'Upcoming bills']}
          >
            <p>
              <strong>Savings goals</strong> track money you have set aside. Create a goal with a
              target amount and target date, then use <strong>Add savings</strong> or{' '}
              <strong>Withdraw</strong> to update it. Goal money is earmarked separately—it does
              not change any account balance or post an extra transaction.
            </p>
            <p>
              <strong>Upcoming bills</strong> holds recurring payments that repeat weekly, monthly,
              or yearly. Add a bill with its amount, account, category, due date, and repeat
              schedule.
            </p>
            <ul className="guide-list">
              <li>
                Select <strong>Record payment</strong> on a bill to log the expense and advance its
                next due date in one step. Overdue bills are marked so you can catch up.
              </li>
              <li>
                Edit a bill to change its details, or delete it to stop future reminders. Payments
                you already recorded stay in your history.
              </li>
              <li>Saldo reminds you about bills; it never pays them automatically.</li>
            </ul>
          </Section>

          <Section id="debts" title="Debts & loans" icon={HandCoins} links={['Debts & Loans']}>
            <p>
              Track credit cards, personal loans, and installments in one place. Choose{' '}
              <strong>Add debt</strong> and enter what you owe, the annual interest rate, the
              monthly payment, and the next due date. Saldo creates an account with a negative
              opening balance for it.
            </p>
            <ul className="guide-list">
              <li>
                Already have an account with a negative balance? Use <strong>Link debt</strong>{' '}
                under Unlinked negative balances instead of entering the balance again.
              </li>
              <li>
                For a card purchase, record an expense against the card account. To log a payment,
                choose <strong>Record payment</strong>, pick the paying account, and enter the total
                paid plus any interest or fees included. The principal lowers the debt; interest
                and fees are recorded as an expense.
              </li>
              <li>
                Avoid entering the same payment again in Transactions or as a recurring bill. Use{' '}
                <strong>Payment history</strong> to edit or delete a payment and its linked fee
                together.
              </li>
              <li>
                <strong>Payment schedule</strong> estimates monthly interest as the annual rate
                divided by 12 and shows the projected payoff. Each full payment advances the due
                date by one month; partial payments carry forward and extra payments cover later
                installments.
              </li>
              <li>
                Saldo never contacts lenders, moves money, or posts estimated interest. If your
                lender changes the terms, edit the debt. Use your statement for actual fees and due
                amounts.
              </li>
            </ul>
          </Section>

          <Section
            id="reports"
            title="Dashboard & reports"
            icon={ChartColumn}
            links={['Dashboard', 'Reports']}
          >
            <p>
              The <strong>Dashboard</strong> is your home base: total balance, income and expenses,
              net cash flow, monthly savings, total debt, and net worth. Use the eye icon to hide
              balances.
            </p>
            <ul className="guide-list">
              <li>
                Pick a date range at the top to scope the cash flow chart, income, expenses,
                category breakdown, and recent transactions. Monthly savings and the budget gauge
                use the last month of the selected range.
              </li>
              <li>
                Choose <strong>Monthly spending</strong> on the cash flow chart to see the trailing
                12 months ending on your selected date.
              </li>
              <li>
                <strong>Reports</strong> groups entries by day, week, month, or year. Filter by
                account and date range, then export CSV, export an Excel spreadsheet, or print.
                Exports contain report data only, not a full backup.
              </li>
            </ul>
          </Section>

          <Section id="backup" title="Backup & restore" icon={Database} links={['Settings']}>
            <div className="guide-tip">
              <ShieldCheck size={18} aria-hidden />
              <div>
                <strong>Keep backups outside your browser.</strong> Clearing site data, resetting
                your browser, or using a private window can erase local records. Export a JSON
                backup regularly and keep it private—backup files are not encrypted.
              </div>
            </div>
            <ul className="guide-list">
              <li>
                <strong>Manual backup:</strong> open Settings → Backup &amp; Restore and choose{' '}
                <strong>Export JSON</strong>. The file includes all accounts, transactions,
                budgets, goals, bills, debts, and receipt images.
              </li>
              <li>
                <strong>Automatic file backups:</strong> choose a dedicated, private backup folder
                on desktop Chrome or Edge. Saldo writes one JSON file per local day, such as{' '}
                <code>12-22-2026_expense-tracker.json</code>, and updates that same file as you make
                changes. Wait for <strong>Backup Successful</strong> and no pending changes before
                closing Saldo. The browser may ask again for permission after a restart.
              </li>
              <li>
                <strong>Restore or migrate:</strong> choose <strong>Import JSON</strong>, review
                the preview, then pick <strong>Merge data</strong> (keeps local records when IDs
                collide) or <strong>Replace all data</strong> (type <code>delete</code> to
                confirm). Replacement keeps one safety snapshot in this browser so you can undo
                with <strong>Restore safety snapshot</strong>.
              </li>
              <li>
                Automatic backups pause after a restore. Resume when you are ready to replace
                today's backup file.
              </li>
              <li>
                <strong>Stay on the same browser profile and address.</strong> Data is stored per
                site address—different browsers, domains, or installed app copies start with
                separate storage. Export before changing how you open Saldo.
              </li>
            </ul>
          </Section>

          <Section id="reminders" title="Payment reminders" icon={Bell} links={['Settings']}>
            <p>
              Saldo can send optional device notifications before recurring bills and tracked debt
              payments are due. Open <strong>Settings → Payment reminders</strong> to choose
              reminders 7, 3, or 1 day ahead, on the due date, and for daily overdue alerts.
            </p>
            <ul className="guide-list">
              <li>
                Tap <strong>Enable notifications</strong>, allow the system permission, then use{' '}
                <strong>Send test</strong> to make sure alerts arrive.
              </li>
              <li>
                On an iPhone with iOS 16.4 or later, open Saldo in Safari, tap <strong>Share → Add
                to Home Screen</strong>, and launch it from the installed icon before enabling
                notifications.
              </li>
              <li>
                Reminders require an internet connection and a Saldo copy deployed with reminder
                support. If the option is unavailable or a test fails, check notification
                permissions, Focus mode, and your connection.
              </li>
              <li>
                Reminders only cover upcoming bills and tracked debt payments. Changes made offline
                update when you open Saldo online again. Turn reminders off before retiring a
                device or changing web addresses.
              </li>
            </ul>
          </Section>

          <Section id="privacy" title="Privacy & tips" icon={ShieldCheck}>
            <ul className="guide-list">
              <li>
                <strong>Local-first.</strong> Financial records, receipts, and backup files stay on
                your device. There are no accounts, ads, or analytics. Optional reminders send only
                reminder dates and a random device ID—never names or amounts. There is no
                cross-device record sync.
              </li>
              <li>
                <strong>Deletions ask for confirmation.</strong> Type <code>delete</code> in
                lowercase with no spaces to permanently delete records, replace all data, or remove
                a linked fee or receipt. Canceling clears the prompt.
              </li>
              <li>
                <strong>On a phone,</strong> the bottom bar has Dashboard, Transactions, the center{' '}
                <strong>+</strong> button to add transactions, Accounts, and <strong>More</strong>{' '}
                for Budgets, Savings goals, Debts &amp; Loans, Upcoming bills, Categories, Reports,
                this Guide, and Settings.
              </li>
              <li>
                <strong>Appearance:</strong> switch between light and dark mode with the sun or moon
                button in the header or on the Settings page.
              </li>
              <li>
                <strong>Installing:</strong> Saldo is a progressive web app. Use your browser's
                install option to add it to your home screen or desktop for quicker access and
                offline use.
              </li>
            </ul>
          </Section>
        </div>
      </div>
    </div>
  )
}
