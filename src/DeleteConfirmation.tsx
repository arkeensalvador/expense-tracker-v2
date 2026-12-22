import { useId, useState, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { FieldError, Notice, notify } from './Feedback'
import { DELETE_WORD } from './db'
import { message } from './model'
import { Action, Modal } from './ui'

export function DeleteField({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const errorId = useId()
  const mismatch = value !== '' && !DELETE_WORD.startsWith(value)
  return (
    <label className="wide form-select">
      <span>
        Type <strong>{DELETE_WORD}</strong> to confirm
      </span>
      <input
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        pattern={DELETE_WORD}
        aria-invalid={mismatch}
        aria-describedby={mismatch ? errorId : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      />
      {mismatch && <FieldError id={errorId}>Use lowercase delete with no spaces.</FieldError>}
    </label>
  )
}

type ConfirmationProps = {
  title: string
  action: string
  children: ReactNode
  close: () => void
  onConfirm: (word: string) => void | Promise<unknown>
  success?: string
  disabled?: boolean
}

export function DeleteConfirmation({
  title,
  action,
  children,
  close,
  onConfirm,
  success,
  disabled,
}: ConfirmationProps) {
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = word === DELETE_WORD && !busy && !disabled

  async function submit() {
    if (!ready) return
    setBusy(true)
    try {
      await onConfirm(word)
      if (success) notify.success(success)
      close()
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }

  return (
    <Modal
      title={title}
      close={() => {
        if (!busy) close()
      }}
    >
      {children}
      <form
        noValidate
        className="fields"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          void submit()
        }}
      >
        <DeleteField value={word} onChange={setWord} disabled={busy} />
        {error && <Notice error>{error}</Notice>}
        <div className="inline-actions justify-end wide mt-2">
          <button type="button" className="btn" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn destructive" disabled={!ready}>
            {busy ? 'Deleting…' : action}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function DeleteAction({
  label = 'Delete',
  ...props
}: Omit<ConfirmationProps, 'close'> & { label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Action title={label} icon={Trash2} onClick={() => setOpen(true)} />
      {open && <DeleteConfirmation {...props} close={() => setOpen(false)} />}
    </>
  )
}
