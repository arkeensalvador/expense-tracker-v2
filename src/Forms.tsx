import { useId, useState } from 'react'
import { Select, type Choice } from './components/ui/select'
import { useForm, useController, type UseFormReturn } from 'react-hook-form'
import { FieldError, Notice, notify } from './Feedback'
import { parseISO } from 'date-fns'
import { DatePicker, type DateMode } from './components/ui/date-picker'
import {
  uuid,
  accountType,
  accountTypes,
  canUseAccount,
  expenseMethod,
  localTime,
  UserError,
  message,
  symbols,
  day,
  type Debt,
  type Bill,
  type Account,
  type Category,
  type Kind,
} from './model'
import { save, mutate, put, DuplicateError, saveTransaction, DELETE_WORD } from './db'
import { DeleteField } from './DeleteConfirmation'
import { amount, balances, money, displayDate } from './finance'
import { debtOverview, recordPayment, savePlan } from './debt'
import { Modal, useTracker, icons, type Editor } from './ui'

type Fields = Record<string, string>
const textAmount = (value?: number) => (value === undefined ? '' : String(value / 100))
const parseTags = (raw: string) =>
  raw
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)

function validateAmount(raw: string, field: string, signed: boolean) {
  if (field === 'rate' && !raw.trim()) return true
  if (!raw.trim()) return 'Enter an amount.'
  let value
  try {
    value = amount(raw, true)
  } catch (error) {
    return message(error)
  }
  if (field === 'rate') return (value >= 0 && value <= 100000) || 'Enter a rate from 0 to 1,000%.'
  if (field === 'initial' || field === 'interest') return value >= 0 || 'Enter zero or more.'
  return signed || value > 0 || 'Enter an amount greater than zero.'
}
function FormDate({
  form,
  label,
  initial = '',
  mode = 'date',
}: {
  form: UseFormReturn<Fields>
  label: string
  initial?: string
  mode?: DateMode
}) {
  const errorId = useId()
  const { field, fieldState } = useController({
    control: form.control,
    name: mode === 'month' ? 'month' : 'date',
    defaultValue: initial,
    rules: { required: 'Choose a ' + label.toLowerCase() + '.' },
  })
  return (
    <div className="form-select">
      <span>{label}</span>
      <DatePicker
        ref={field.ref}
        label={label}
        mode={mode}
        value={field.value}
        onChange={field.onChange}
        invalid={fieldState.invalid}
        errorId={fieldState.invalid ? errorId : undefined}
      />
      <FieldError id={errorId}>{fieldState.error?.message}</FieldError>
    </div>
  )
}
function FormSelect({
  onSelect,
  form,
  name,
  label,
  initial = '',
  options,
  placeholder,
  required = true,
}: {
  form: UseFormReturn<Fields>
  name: string
  label: string
  initial?: string
  onSelect?: (value: string) => void
  options: readonly Choice[]
  placeholder?: string
  required?: boolean
}) {
  const errorId = useId()
  const { field, fieldState } = useController({
    control: form.control,
    name,
    defaultValue: initial,
    rules: {
      required:
        required &&
        (name === 'categoryId'
          ? 'Choose a category.'
          : name === 'accountId' || name === 'toId'
            ? 'Choose an account.'
            : 'Choose an option.'),
    },
  })
  return (
    <div className="form-select">
      <span>{label}</span>
      <Select
        label={label}
        ref={field.ref}
        onBlur={field.onBlur}
        required={required}
        invalid={fieldState.invalid}
        errorId={fieldState.invalid ? errorId : undefined}
        value={field.value ?? ''}
        onChange={(value) => {
          field.onChange(value)
          onSelect?.(value)
        }}
        placeholder={placeholder}
        options={options}
      />
      <FieldError id={errorId}>{fieldState.error?.message}</FieldError>
    </div>
  )
}
function Style({ item, form }: { item?: Account | Category; form: UseFormReturn<Fields> }) {
  const { register } = form
  return (
    <>
      <FormSelect
        form={form}
        name="icon"
        label="Icon"
        initial={item?.icon ?? 'Wallet'}
        options={symbols.map((s) => ({ value: s, label: s, icon: icons[s] }))}
      />
      <label>
        Color
        <input type="color" {...register('color')} defaultValue={item?.color ?? '#08796c'} />
      </label>
    </>
  )
}
async function receiptURL(file: File) {
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 5242880 ||
    !file.size
  )
    throw new UserError('Choose a PNG, JPEG or WebP receipt up to 5 MB.')
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new UserError('Could not read the receipt.'))
    reader.readAsDataURL(file)
  })
}
function PaymentPreview({
  form,
  balance,
  total,
  fees,
}: {
  form: UseFormReturn<Fields>
  balance: number
  total: number
  fees: number
}) {
  const paid = form.watch('amount', textAmount(total))
  const charges = form.watch('interest', textAmount(fees))
  let principal
  try {
    const interest = amount(charges || '0', true)
    principal = amount(paid) - interest
    if (interest < 0 || principal <= 0 || principal > balance) return null
  } catch {
    return null
  }
  return (
    <div className="wide between" aria-live="polite">
      <span>{money(principal)} principal</span>
      <strong>{money(balance - principal)} left after payment</strong>
    </div>
  )
}

export function Forms({ editor: e, close }: { editor: Editor; close: () => void }) {
  const { data, today, ask } = useTracker()
  const form = useForm<Fields>({ shouldUnregister: true })
  const formId = useId()
  const {
    register,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = form
  const tx = e.form === 'transaction' ? e.entry : undefined
  const bill = e.form === 'transaction' ? e.bill : undefined
  const [kind, setKind] = useState<Kind>(
    tx?.type ?? (e.form === 'transaction' ? e.kind : undefined) ?? 'expense',
  )
  const [removeReceipt, setRemoveReceipt] = useState(false)
  const [word, setWord] = useState('')
  const [error, setError] = useState('')
  const [file, setFile] = useState<File>()
  const item = 'item' in e ? e.item : undefined
  const editing = !!item || !!(tx && e.form === 'transaction' && !e.copy)
  const plan =
    e.form === 'payment'
      ? debtOverview(data, today).plans.find((p) => p.debt.id === e.debtId)
      : undefined
  const previous =
    e.form === 'payment' ? plan?.history.find((row) => row.entry.id === e.entryId) : undefined
  const deletingFee =
    !!previous?.charge && Number(form.watch('interest', textAmount(previous.charge.amount))) === 0
  const deletingReceipt = !!tx?.receipt && (removeReceipt || (editing && !!file))
  const needsConfirmation = deletingFee || deletingReceipt
  const paymentAmount = previous?.total ?? (plan ? Math.min(plan.remaining, plan.dueAmount) : 0)
  const editingPayment = e.form === 'payment' && !!e.entryId
  const eligible =
    e.form === 'debt' && !e.item
      ? balances(data.accounts, data.transactions).filter(
          (a) => a.balance < 0 && !data.debts.some((d) => d.id === a.id),
        )
      : []
  const sources =
    e.form === 'payment'
      ? balances(data.accounts, data.transactions).filter(
          (a) => !a.archived && canUseAccount(data, a, 'transfer'),
        )
      : []
  const linked = e.form === 'debt' ? (form.watch('link') ?? e.link ?? '') : ''
  const debtAccount = e.form === 'debt' ? data.accounts.find((a) => a.id === e.item?.id) : undefined
  const titles = {
    debt: 'debt',
    payment: 'payment',
    transaction: 'transaction',
    category: 'category',
    budget: 'budget',
    account: 'account',
    goal: 'savings goal',
    bill: 'recurring bill',
    allocate: 'savings',
  }
  const title =
    e.form === 'payment'
      ? editingPayment
        ? 'Edit payment'
        : 'Record payment'
      : e.form === 'allocate'
        ? (e.withdraw ? 'Withdraw from ' : 'Add to ') + e.item.name
        : bill
          ? 'Record bill payment'
          : (e.form === 'transaction' && e.copy ? 'Duplicate ' : editing ? 'Edit ' : 'Add ') +
            titles[e.form]
  function fieldState(field: string) {
    return {
      'aria-invalid': !!errors[field],
      'aria-describedby': errors[field] ? formId + field : undefined,
    }
  }
  function fieldError(field: string) {
    return <FieldError id={formId + field}>{errors[field]?.message}</FieldError>
  }
  const nameInput = () => (
    <label className="wide">
      {e.form === 'debt' ? 'Lender or card name' : 'Name'}
      <input
        required
        maxLength={80}
        {...register('name', { validate: (value) => !!value.trim() || 'Enter a name.' })}
        {...fieldState('name')}
        placeholder={e.form === 'debt' ? 'e.g. GLoan or BPI Visa' : undefined}
        defaultValue={debtAccount?.name ?? (item && 'name' in item ? item.name : '')}
      />
      {fieldError('name')}
    </label>
  )
  function cash(label: string, value?: number, field = 'amount') {
    return (
      <label>
        {label} ({field === 'rate' ? '%' : '₱'})
        <input
          inputMode="decimal"
          required={field !== 'rate'}
          placeholder="0.00"
          {...register(field, {
            validate: (raw) => validateAmount(raw, field, e.form === 'account'),
            onChange: field === 'interest' ? () => setWord('') : undefined,
          })}
          {...fieldState(field)}
          defaultValue={textAmount(value)}
        />
        {fieldError(field)}
      </label>
    )
  }
  function available(role: Kind | 'destination', current?: string) {
    return data.accounts.filter(
      (a) => (!a.archived || a.id === current) && canUseAccount(data, a, role),
    )
  }
  const original = editing ? tx?.accountId : undefined
  const preferred =
    tx?.accountId ?? bill?.accountId ?? (e.form === 'transaction' ? e.accountId : undefined)
  const choices = e.form === 'transaction' ? available(kind, original) : []
  const initialAccount = preferred
    ? (choices.find((a) => a.id === preferred)?.id ?? '')
    : choices[0]?.id
  const selected = e.form === 'transaction' ? form.watch('accountId', initialAccount ?? '') : ''
  function account(label: string, value?: string, field = 'accountId') {
    const options = available(field === 'toId' ? 'destination' : kind, editing ? value : undefined)
    return (
      <FormSelect
        key={field}
        onSelect={
          field === 'accountId' && e.form === 'transaction' && kind === 'expense'
            ? (id) => {
                if (id !== selected) form.setValue('method', expenseMethod(data, id))
              }
            : undefined
        }
        form={form}
        name={field}
        label={label}
        initial={options.find((a) => a.id === value)?.id}
        placeholder="Select account"
        options={options.map((a) => ({
          value: a.id,
          label: a.name + (a.archived ? ' (archived)' : ''),
        }))}
      />
    )
  }
  function category(type: string, value?: string | null, optional = false) {
    const categories = data.categories
      .filter((c) => c.type === type)
      .map((c) => ({ value: c.id, label: c.name }))
    return (
      <FormSelect
        key={type}
        form={form}
        name="categoryId"
        label="Category"
        initial={value ?? ''}
        required={!optional}
        placeholder="Select category"
        options={optional ? [{ value: '', label: 'Overall budget' }, ...categories] : categories}
      />
    )
  }
  async function submit(f: Fields) {
    if (needsConfirmation && word !== DELETE_WORD) return
    setError('')
    try {
      const id = item?.id ?? uuid()
      switch (e.form) {
        case 'debt': {
          const rate = amount(f.rate.trim() || '0', true)
          if (rate < 0 || rate > 100000)
            throw new UserError('Enter an annual rate from 0 to 1,000%.')
          const changed =
            e.item && (e.item.firstDue !== f.date || e.item.monthly !== amount(f.monthly))
          if (changed) {
            const restart = await ask({
              title: 'Restart the payment schedule?',
              description: (
                <>
                  The new schedule for <strong>{f.name}</strong> starts on{' '}
                  <strong>{displayDate(f.date)}</strong>. Previous payments stay in your history and
                  won’t count toward the new schedule.
                </>
              ),
              action: 'Restart schedule',
            })
            if (!restart) return
          }
          await savePlan(
            {
              kind: f.kind as Debt['kind'],
              annualRate: rate,
              monthly: amount(f.monthly),
              firstDue: f.date,
            },
            {
              edit: e.item,
              name: f.name,
              link: f.link || undefined,
              opening: e.item || f.link ? undefined : amount(f.opening),
            },
          )
          break
        }
        case 'payment': {
          const payment = {
            debtId: e.debtId,
            entryId: e.entryId,
            accountId: f.accountId,
            total: amount(f.amount),
            interest: amount(f.interest || '0', true),
            date: f.date,
          }
          try {
            await recordPayment(payment, false, word)
          } catch (err) {
            if (!(err instanceof DuplicateError)) throw err
            const proceed = await ask({
              title: 'Possible duplicate payment',
              description: (
                <>
                  A matching principal payment to <strong>{plan?.account.name}</strong> already
                  exists for {displayDate(payment.date, 'MMM d, yyyy · h:mm a')}. Saving this{' '}
                  {money(payment.total)} payment will count both.
                </>
              ),
              action: 'Save payment',
            })
            if (!proceed) return
            await recordPayment(payment, true, word)
          }
          break
        }
        case 'account':
          await save('accounts', {
            id,
            name: f.name,
            accountType: f.accountType as Account['accountType'],
            opening: amount(f.amount, true),
            archived: e.item?.archived ?? false,
            color: f.color,
            icon: f.icon as Account['icon'],
          })
          break
        case 'category':
          await save('categories', {
            id,
            name: f.name,
            type: e.kind,
            color: f.color,
            icon: f.icon as Category['icon'],
          })
          break
        case 'budget':
          await save('budgets', {
            id,
            month: f.month,
            limit: amount(f.amount),
            categoryId: f.categoryId || null,
          })
          break
        case 'goal':
          await mutate((d) =>
            put(d, 'savingsGoals', {
              id,
              name: f.name,
              target: amount(f.amount),
              date: f.date,
              entries:
                d.savingsGoals.find((g) => g.id === id)?.entries ??
                (f.initial && amount(f.initial, true) !== 0
                  ? [{ date: day(), amount: amount(f.initial) }]
                  : []),
            }),
          )
          break
        case 'allocate':
          await mutate((d) => {
            const g = d.savingsGoals.find((g) => g.id === id)
            if (!g) throw new UserError('This goal no longer exists.')
            put(d, 'savingsGoals', {
              ...g,
              entries: [
                ...g.entries,
                { date: day(), amount: amount(f.amount) * (e.withdraw ? -1 : 1) },
              ],
            })
          })
          break
        case 'bill':
          await save('recurringTransactions', {
            id,
            name: f.name,
            date: f.date,
            amount: amount(f.amount),
            categoryId: f.categoryId,
            accountId: f.accountId,
            interval: f.interval as Bill['interval'],
            anchor: e.item?.date === f.date ? e.item.anchor : parseISO(f.date).getDate(),
          })
          break
        case 'transaction': {
          const now = new Date().toISOString()
          const entry = {
            id: editing ? tx!.id : id,
            type: kind,
            amount: amount(f.amount),
            categoryId: kind === 'transfer' ? null : f.categoryId,
            accountId: f.accountId,
            toId: kind === 'transfer' ? f.toId : null,
            date: f.date,
            description: f.description || '',
            method:
              kind === 'expense'
                ? f.method
                : editing && tx?.type === kind
                  ? tx.method
                  : kind === 'transfer'
                    ? 'Transfer'
                    : 'Income',
            tags: parseTags(f.tags ?? ''),
            receipt: file ? await receiptURL(file) : removeReceipt ? null : (tx?.receipt ?? null),
            createdAt: editing ? tx!.createdAt : now,
            updatedAt: now,
          }
          try {
            await saveTransaction(entry, false, bill, word)
          } catch (err) {
            if (!(err instanceof DuplicateError)) throw err
            const proceed = await ask({
              title: 'Possible duplicate transaction',
              description: (
                <>
                  A matching {entry.type} of <strong>{money(entry.amount)}</strong> already exists
                  for {displayDate(entry.date, 'MMM d, yyyy · h:mm a')}. Saving will count both
                  transactions.
                </>
              ),
              action: 'Save anyway',
            })
            if (!proceed) return
            await saveTransaction(entry, true, bill, word)
          }
        }
      }
      const label = titles[e.form]
      notify.success(
        e.form === 'payment'
          ? editingPayment
            ? 'Payment updated'
            : 'Payment recorded'
          : e.form === 'allocate'
            ? 'Savings updated'
            : bill
              ? 'Payment recorded'
              : label.charAt(0).toUpperCase() + label.slice(1) + (editing ? ' updated' : ' added'),
      )
      close()
    } catch (err) {
      setError(message(err))
    }
  }
  return (
    <Modal title={title} close={close}>
      <form noValidate className="fields" onSubmit={handleSubmit(submit, () => setError(''))}>
        {e.form === 'debt' && (
          <>
            {eligible.length > 0 && (
              <div className="wide">
                <FormSelect
                  form={form}
                  name="link"
                  label="Debt account"
                  initial={e.link ?? ''}
                  required={false}
                  options={[
                    { value: '', label: 'Create a new account' },
                    ...eligible.map((a) => ({
                      value: a.id,
                      label: a.name + ' · ' + money(-a.balance) + ' owed',
                    })),
                  ]}
                />
              </div>
            )}
            {!linked && nameInput()}
            <FormSelect
              form={form}
              name="kind"
              label="Debt type"
              initial={e.item?.kind ?? 'Credit card'}
              options={['Credit card', 'Personal loan', 'Installment plan']}
            />
            {!linked && !e.item && cash('Outstanding balance', undefined, 'opening')}
            {cash('Annual interest', e.item?.annualRate ?? 0, 'rate')}
            {cash('Monthly payment', e.item?.monthly, 'monthly')}
            <FormDate label="First due date" form={form} initial={e.item?.firstDue ?? today} />
            <p className="wide muted">
              {e.item
                ? 'Changing the payment or first due date restarts the schedule. Choose the next unpaid date. You can correct the opening balance in Accounts.'
                : linked
                  ? 'Uses the existing account balance. Earlier transfers stay in history.'
                  : 'Enter what you owe as a positive amount. Saldo creates a matching account with a negative starting balance.'}{' '}
              Interest is used for estimates only.
            </p>
          </>
        )}
        {e.form === 'payment' && plan && (
          <>
            <div className="wide payment-context">
              <strong>{plan.account.name}</strong>
              <span>{money(plan.remaining)} outstanding</span>
            </div>
            <FormSelect
              form={form}
              name="accountId"
              label="Pay from"
              initial={previous?.entry.accountId ?? sources[0]?.id}
              placeholder="Select account"
              options={sources.map((a) => ({
                value: a.id,
                label: a.name + ' · ' + money(a.balance),
              }))}
            />
            <FormDate
              label="Payment date"
              form={form}
              mode="datetime"
              initial={previous?.entry.date ?? localTime()}
            />
            {cash('Total paid', paymentAmount)}
            {cash('Included interest & fees', previous?.charge?.amount ?? 0, 'interest')}
            <PaymentPreview
              form={form}
              balance={plan.remaining + (previous?.entry.amount ?? 0)}
              total={paymentAmount}
              fees={previous?.charge?.amount ?? 0}
            />
            <div className="wide muted">
              <p>
                Record payments you’ve already made. Include interest and fees only if you haven’t
                recorded them separately.
              </p>
            </div>
            {!sources.length && (
              <Notice error>Add an active payment account in Accounts first.</Notice>
            )}
          </>
        )}
        {e.form === 'transaction' && (
          <>
            {!bill && (
              <div className="segmented wide">
                {(['expense', 'income', 'transfer'] as const).map((k) => (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={k === kind}
                    onClick={() => {
                      if (kind === k) return
                      form.setValue('categoryId', k === tx?.type ? (tx.categoryId ?? '') : '')
                      if (!available(k, original).some((a) => a.id === selected))
                        form.setValue('accountId', '')
                      setKind(k)
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
            {cash('Amount', tx?.amount ?? bill?.amount)}
            <FormDate
              label="Date and time"
              mode="datetime"
              form={form}
              initial={tx?.date ?? localTime()}
            />
            {account(kind === 'transfer' ? 'From account' : 'Account', initialAccount)}
            {kind === 'transfer'
              ? account('To account', tx?.toId ?? undefined, 'toId')
              : category(kind, kind === tx?.type ? tx?.categoryId : bill?.categoryId)}
            <label className="wide">
              Description
              <input
                placeholder="What was this for?"
                maxLength={300}
                {...register('description')}
                defaultValue={tx?.description ?? bill?.name}
              />
            </label>
            {kind === 'expense' && (
              <FormSelect
                form={form}
                name="method"
                label="Payment method"
                initial={
                  tx?.type === 'expense' && tx.accountId === selected
                    ? tx.method
                    : expenseMethod(data, selected)
                }
                options={Array.from(
                  new Set([
                    'Cash',
                    'E-wallet',
                    'Debit card',
                    'Credit card',
                    'Bank transfer',
                    'Other',
                    ...(tx?.type === 'expense' ? [tx.method] : []),
                  ]),
                )}
              />
            )}
            <label>
              Tags
              <input
                placeholder="Comma separated"
                {...register('tags', {
                  validate: (raw) => {
                    const tags = parseTags(raw)
                    if (tags.length > 20) return 'Use up to 20 tags.'
                    return (
                      tags.every((tag) => tag.length <= 40) || 'Use up to 40 characters per tag.'
                    )
                  },
                })}
                {...fieldState('tags')}
                defaultValue={tx?.tags.join(', ')}
              />
              {fieldError('tags')}
            </label>
            <label className="wide">
              Receipt (optional, up to 5 MB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(ev) => {
                  setFile(ev.target.files?.[0])
                  setRemoveReceipt(false)
                  setWord('')
                }}
              />
            </label>
            {tx?.receipt && !file && (
              <div className="wide">
                <img src={tx.receipt} className="max-h-56" alt="Saved receipt" />
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setRemoveReceipt(!removeReceipt)
                    setWord('')
                  }}
                >
                  {removeReceipt ? 'Keep receipt' : 'Remove receipt'}
                </button>
              </div>
            )}
          </>
        )}
        {e.form === 'account' && (
          <>
            {nameInput()}
            <FormSelect
              form={form}
              name="accountType"
              label="Account type"
              initial={e.item ? accountType(e.item) : 'Bank account'}
              options={accountTypes}
            />
            <div className="wide">{cash('Opening balance', e.item?.opening ?? 0)}</div>
            <Style item={e.item} form={form} />
          </>
        )}
        {e.form === 'category' && (
          <>
            {nameInput()}
            <Style item={e.item} form={form} />
          </>
        )}
        {e.form === 'budget' && (
          <>
            <FormDate label="Month" mode="month" form={form} initial={e.item?.month ?? e.period} />
            {category('expense', e.item?.categoryId, true)}
            <div className="wide">{cash('Monthly limit', e.item?.limit)}</div>
          </>
        )}
        {e.form === 'goal' && (
          <>
            {nameInput()}
            {cash('Target', e.item?.target)}
            <FormDate label="Target date" form={form} initial={e.item?.date} />
            {!editing && cash('Already saved', 0, 'initial')}
          </>
        )}
        {e.form === 'allocate' && (
          <div className="wide">
            {cash('Amount')}
            <p className="muted mt-2">
              Allocations only affect your savings goals. Account balances stay the same.
            </p>
          </div>
        )}
        {e.form === 'bill' && (
          <>
            {nameInput()}
            {cash('Amount', e.item?.amount)}
            <FormDate label="Due date" form={form} initial={e.item?.date ?? day()} />
            {account('Account', e.item?.accountId)}
            {category('expense', e.item?.categoryId)}
            <FormSelect
              form={form}
              name="interval"
              label="Repeat"
              initial={e.item?.interval ?? 'monthly'}
              options={[
                { value: 'weekly', label: 'Weekly' },
                { value: 'monthly', label: 'Monthly' },
                { value: 'yearly', label: 'Yearly' },
              ]}
            />
            <p className="wide muted">
              Record each payment to add the expense and move the due date forward.
            </p>
          </>
        )}
        {needsConfirmation && (
          <>
            <p className="wide muted">
              {deletingFee
                ? 'Saving will delete the linked interest and fees entry.'
                : file
                  ? 'Saving will replace the existing receipt.'
                  : 'Saving will remove the receipt from this transaction.'}
            </p>
            <DeleteField value={word} onChange={setWord} disabled={isSubmitting} />
          </>
        )}
        {error && <Notice error>{error}</Notice>}
        <div className="inline-actions justify-end wide mt-2">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button
            disabled={isSubmitting || (needsConfirmation && word !== DELETE_WORD)}
            className={needsConfirmation ? 'btn destructive' : 'btn primary'}
          >
            {isSubmitting
              ? 'Saving…'
              : editingPayment
                ? 'Save changes'
                : e.form === 'allocate'
                  ? e.withdraw
                    ? 'Withdraw'
                    : 'Add savings'
                  : editing
                    ? 'Save changes'
                    : title}
          </button>
        </div>
      </form>
    </Modal>
  )
}
