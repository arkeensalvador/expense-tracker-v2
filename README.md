# Saldo

A personal expense tracker for Philippine pesos. Saldo keeps financial records in IndexedDB. Tracking, in-app reminders and backups work without an account or backend. Optional device notifications use Vercel and Redis. All fonts, icons and scripts are bundled locally.

## Run and install

Use Node.js 24 and npm. From the project folder, run

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Open [the production preview](http://127.0.0.1:4173/) while the server is running. Let the first page finish loading so the service worker can cache the app. Use the browser’s install option if offered. Reload offline to check the cache. On Windows, use `npm.cmd` if PowerShell blocks npm scripts.

For development, use `npm run dev`. The service worker runs in production builds. A static deployment of `dist/` supports local tracking. To receive push notifications, deploy the project as described below. The preview server is for local use.

**Use the same browser profile and address each time.** Scheme, hostname and port define the storage origin. For example, localhost and 127.0.0.1 have separate data, as do the dev and preview ports. Export JSON before changing origins or clearing site data. Browser storage may be evicted, especially in private sessions. Saldo requests persistent storage when supported. The browser decides whether to grant it.

## Everyday use

Every deletion requires typing exactly `delete` in lowercase with no spaces. For bulk deletion, one confirmation covers the selected transactions and any linked payment entries. Canceling clears the confirmation. The same check protects saved receipt removal or replacement, removal of linked fees, and **Replace all data** during a restore. Archiving accounts and merging backups keep existing records.

- Open **Accounts** to set opening balances or add wallets. Select an account name for its history. Archiving hides a wallet from new transactions and keeps its history and balance in the total.
- To delete an active or archived wallet, select the trash icon on its row. Review the opening balance and any linked repayment plan, type exactly `delete` in lowercase, then confirm. This permanently removes the account and any plan shown in the confirmation. Accounts linked to transactions, transfers or recurring bills must be kept until those records are moved. Archive the account to preserve its history.
- Use **Add transaction** to enter an expense, income or transfer. Add optional tags separated by commas and a JPEG, PNG or WebP receipt up to 5 MiB. Matching type, accounts, category, amount and local minute prompt for duplicate confirmation. In **Transactions**, use the pencil to inspect the receipt or edit details. Select all applies to all filtered pages.
- **Categories** lets you change names, colors and icons. Deleting a referenced category requires reassignment. Resolve overlapping monthly limits before combining categories.
- Set an overall limit or individual category limits in **Budgets**. Each month has independent records. The gauge uses the overall limit. Spending warnings appear at 50%, 80% and 100%.
- **Savings goals** track earmarked money separately. Monthly savings equal allocations less withdrawals. No extra transaction is posted. **Upcoming bills** supports weekly, monthly and yearly reminders. Record payment to create an expense and advance its due date together.
- **Dashboard** shows the current total balance, all account balances, current goals and scheduled bills. Its date filter scopes cash flow, income, expenses, category breakdown and recent transactions. Monthly savings and budget use the last month of the selected range. Choose **Monthly spending** on the cash flow chart for the trailing 12 months ending on the selected date.
- **Reports** groups entries by day, Monday-based week, month or year. Select an account or date range. Budget performance uses whole months across accounts. Export CSV, Excel XML Spreadsheet 2003 or print. The chart shows up to 500 intervals. Tables and exports use all matching records. Spreadsheet exports contain report data only.
- On a phone, use the center plus button for transactions and **More** for planning, reports and settings.

## Debts and loans

1. Open **Debts & Loans** from the sidebar or **More** on mobile. Choose **Add debt** for a credit card, personal loan or installment plan. Enter the amount outstanding as a positive number, the annual interest rate in percent, the monthly payment and the next unpaid due date. This creates an account with a negative opening balance. If the account already exists with a negative balance, choose **Link debt** to use it directly.
2. For a new card purchase, record an expense against the card. To log a repayment, choose **Record payment**, select the paying account and enter the total paid and any included interest or fees. For example, a ₱1,100 payment including ₱100 of interest transfers ₱1,000 toward the debt and records a ₱100 expense. Leave charges at zero if you already recorded them on the card. Avoid entering the same payment again in Transactions or as a recurring bill.
3. Check **Payment history** to correct or delete a payment. A split payment and its fee are edited and removed together. Ordinary transfers into a debt account also reduce the outstanding amount. The progress bar compares principal paid with principal paid plus the current outstanding balance. New charges can lower the percentage.
4. **Payment schedule** estimates monthly interest on the declining balance using the annual percentage divided by 12. It treats charges in partial payments as interest already paid that month. Each full monthly payment advances the due date by one month. Partial payments carry forward and extra payments cover later installments. Transfers entered before linking stay in history. Changing the monthly payment or first due date starts a fresh schedule. Set the next unpaid date when a lender revises the terms or a card starts a new repayment cycle.

The dashboard shows tracked debt, balances before tracked debt, and net worth across all accounts. Net worth includes each account once, including unlinked negative balances. The dashboard and **Upcoming bills** show in-app reminders and overdue status. Saldo does not contact lenders, send money, post estimated interest or send background notifications. Use your statement for actual fees and due amounts.

## Back up your records

Open **Settings → Backup & Restore**. Use **Choose Backup Folder**, select a dedicated private folder, allow read and write access and confirm enabling backups. A successful write creates a file such as `12-22-2026_expense-tracker.json`. A change on the same local day replaces that file. The next day uses its own file. Avoid sharing the folder between different datasets.

Writes start two seconds after changes settle. A queue and Web Locks where available serialize writes. A change during a write schedules the new committed state. The app checks the local date while open and on resume. It skips unused days. Browsers can suspend background pages. **Wait for Backup Successful and no pending changes before closing.** Changes remain in IndexedDB if the file write fails. The next launch checks for pending changes. Use **Backup Now** to retry and check the last successful time.

Automatic file backups need the File System Access directory picker, a secure context and permission. Try desktop Chrome or Edge. The browser may ask again after restart. Use **Grant permission** or reselect a moved folder. If directory writes are unavailable, use **Export JSON** and **Import JSON**. Manual downloads are user initiated and the browser may number repeated downloads. Keep copies outside browser storage. Saldo never uploads records or adds analytics. Files and browser records are unencrypted.

## Restore or migrate

1. Export the current data before attempting a migration. Select **Import JSON** and choose a Saldo backup.
2. Review the export date, table counts and conflicts. The importer checks the application ID, schema version, PHP currency, amounts, dates, IDs, attachments and references.
3. **Merge data** retains local records when IDs collide. It also retains a local budget if the incoming month and category match. A different transaction UUID is treated as a distinct entry. Invalid references cancel the operation.
4. **Replace all data** keeps one safety snapshot in this browser as part of the same atomic transaction. Each replacement supersedes the previous snapshot. Use **Restore safety snapshot** to preview it and choose replacement to undo. Clearing browser storage also clears the snapshot.
5. Confirm the selected method and choose **Restore data**. Check balances, history and budgets. Automatic backups pause after either method. Resume only when ready to replace today’s file. Copy the existing file elsewhere first if you need it.

## Implementation

React, TypeScript, Vite, Tailwind, shadcn/ui, Lucide, Recharts, Dexie, React Hook Form, Zod, date-fns and vite-plugin-pwa.

- `src/model.ts` defines record schemas and cross-table validation. Every monetary field is an integer number of centavos. Transaction dates are local wall times. Audit and export timestamps use ISO instants.
- `src/db.ts` defines the `personal-expense-tracker` Dexie database. Version 1 defines financial tables, settings and backup metadata. Version 2 adds the safety snapshot store. Version 3 adds repayment plans linked by account ID. Database writes, reference checks and pending revisions are atomic. The interface subscribes to Dexie live queries.
- `src/finance.ts` derives balances, spending, budget usage and reports. Transfers move funds without counting as income or expenses.
- `src/backup.ts` handles permission, daily writes, serialization and resumption. Portable schema v2 contains transactions, categories, accounts, debt plans, budgets, savings goals, recurring bills and settings. Version 1 backups and safety snapshots still import with an empty debt list. Receipts are base64 image data URLs. Permission handles, operational metadata, safety snapshots and temporary UI state stay on the device. Large receipt collections increase memory and storage requirements during backup and restore.
- `src/export.ts` generates spreadsheet-safe report exports. The Workbox build uses an npm override for its transitive glob dependency to address audit findings.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm audit
```

Vitest uses fake IndexedDB and a controlled filesystem and clock. The rollover test writes twice on December 22, advances to December 23, checks the previous file and restores that earlier backup. Other tests cover failed writes, rollback, permissions, concurrent edits and date boundaries.

For end-to-end tests, start the production preview on 127.0.0.1 port 4173 and run these in another terminal with Python installed.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
python tests/debt_browser.py
python tests/feedback_browser.py
```

Playwright uses a fresh profile, goes offline, checks persistence and financial workflows, tests a browser without the directory picker and substitutes a real origin-private directory for the native picker. It does not access your personal records or backup folder.

For a manual check, use a separate browser profile and an empty test folder. Confirm two same-day saves leave one JSON file containing both entries. Reopen the browser, check permission handling, revoke access, and verify that an additional transaction stays in history while a permission warning appears. Reauthorize, check the file again and verify that restoring pauses writes. Native prompts and permission retention vary by browser and device.
