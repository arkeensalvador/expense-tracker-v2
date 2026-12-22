import { useEffect, useState } from 'react'
import { Bell, BellOff, Send } from 'lucide-react'
import { Notice } from './Feedback'
import { message } from './model'
import { preparePush, supportIssue, type Reminders } from './push'
import { Panel } from './ui'

type Setup = Awaited<ReturnType<typeof preparePush>>
export function NotificationSettings({ reminders }: { reminders: Reminders }) {
  const { prefs, change, enable, disable, test, error, busy, syncing, retry, refresh } = reminders
  const enabled = !!prefs.device
  const issue = supportIssue()
  const [setup, setSetup] = useState<Setup>()
  const [unavailable, setUnavailable] = useState('')
  useEffect(() => {
    if (enabled || issue) return
    let active = true
    setSetup(undefined)
    setUnavailable('')
    preparePush()
      .then((value) => {
        if (active) setSetup(value)
      })
      .catch((e) => {
        if (active) setUnavailable(message(e))
      })
    return () => {
      active = false
    }
  }, [enabled, issue, refresh])
  const paused =
    !prefs.bills && !prefs.debts
      ? 'Select at least one payment type to receive reminders.'
      : !prefs.days.length && !prefs.dueToday && !prefs.overdue
        ? 'Choose when you want to be reminded.'
        : ''
  const status = !enabled
    ? 'Off'
    : error || issue
      ? 'Check setup'
      : syncing
        ? 'Updating…'
        : paused
          ? 'Paused'
          : 'On'
  function option(key: 'bills' | 'debts' | 'dueToday' | 'overdue' | 'private', label: string) {
    return (
      <label>
        <input
          type="checkbox"
          checked={prefs[key]}
          onChange={(e) => change({ [key]: e.target.checked })}
        />
        {label}
      </label>
    )
  }
  return (
    <Panel
      className="reminders"
      title="Payment reminders"
      action={
        <span className={status === 'On' ? 'reminder-status live' : 'reminder-status'}>
          {status}
        </span>
      }
    >
      <p className="muted">
        Get one notification around 9 AM Philippine time on days with reminders.
      </p>
      <fieldset disabled={busy}>
        <div>
          <strong>Payments</strong>
          <div className="reminder-options">
            {option('bills', 'Recurring bills')}
            {option('debts', 'Credit cards and loans')}
          </div>
        </div>
        <div>
          <strong>Before the due date</strong>
          <div className="reminder-options">
            {[7, 3, 1].map((n) => (
              <label className="reminder-day" key={n}>
                <input
                  type="checkbox"
                  checked={prefs.days.includes(n)}
                  onChange={(e) =>
                    change({
                      days: e.target.checked
                        ? [...prefs.days, n]
                        : prefs.days.filter((d) => d !== n),
                    })
                  }
                />
                {n === 1 ? '1 day' : n + ' days'}
              </label>
            ))}
          </div>
        </div>
        <div>
          <strong>On and after the due date</strong>
          <div className="reminder-options">
            {option('dueToday', 'On the due date')}
            {option('overdue', 'Daily when overdue')}
          </div>
        </div>
        <div>
          <strong>Lock Screen privacy</strong>
          <div className="reminder-options">{option('private', 'Hide names and amounts')}</div>
        </div>
      </fieldset>
      {!prefs.private && (
        <Notice>Anyone who can see your notifications may see payment names and amounts.</Notice>
      )}
      <p className="muted">
        Enabling reminders sends a random device ID, push subscription and reminder dates to the
        delivery service. Names and amounts stay on this device.
      </p>
      {paused && <p className="muted">{paused}</p>}
      {!enabled && !setup && !issue && !unavailable && !error && (
        <p className="reminder-info" role="status">
          Preparing notifications…
        </p>
      )}
      {error ? (
        <Notice error>{error}</Notice>
      ) : (
        (issue || (!enabled && unavailable)) && (
          <p className="reminder-info">{issue || unavailable}</p>
        )
      )}
      <div className="inline-actions" data-tour="reminder-actions">
        {enabled ? (
          <>
            <button className="btn primary" disabled={busy || syncing || !!issue} onClick={test}>
              <Send />
              Send test
            </button>
            <button className="btn" disabled={busy} onClick={disable}>
              <BellOff />
              Turn off
            </button>
          </>
        ) : (
          <button
            className="btn primary"
            disabled={busy || !!issue || !!paused || !setup}
            onClick={() => setup && enable(setup)}
          >
            <Bell />
            Enable notifications
          </button>
        )}
        {!issue && (error || (!enabled && unavailable)) && (
          <button className="link" disabled={busy || syncing} onClick={retry}>
            Retry
          </button>
        )}
      </div>
    </Panel>
  )
}
