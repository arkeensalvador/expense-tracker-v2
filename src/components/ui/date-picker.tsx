import { useId, useState, type Ref } from 'react'
import { FieldError } from '@/Feedback'
import * as Popover from '@radix-ui/react-popover'
import { DayPicker } from 'react-day-picker'
import { addMonths, format, isSameMonth, parseISO, startOfMonth, startOfYear } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { day, localTime, month } from '@/model'

export type DateMode = 'date' | 'month' | 'datetime'
type DatePickerProps = {
  label: string
  value: string
  onChange: (value: string) => void
  mode?: DateMode
  clearable?: boolean
  invalid?: boolean
  errorId?: string
  ref?: Ref<HTMLButtonElement>
}

const patterns = { date: 'MMM d, yyyy', month: 'MMMM yyyy', datetime: 'MMM d, yyyy · HH:mm' }

export function DatePicker({
  label,
  value,
  onChange,
  mode = 'date',
  clearable,
  invalid,
  errorId,
  ref,
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const display = value
    ? format(parseISO(value), patterns[mode])
    : clearable
      ? label
      : 'Select date'
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        ref={ref}
        type="button"
        className="control-trigger date-trigger select-field"
        aria-label={label}
        aria-description={display}
        aria-invalid={invalid}
        aria-describedby={errorId}
        data-placeholder={value ? undefined : ''}
      >
        <span>{display}</span>
        <CalendarDays size={17} aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="calendar-popup"
          aria-label={label + ' calendar'}
          align="start"
          sideOffset={6}
          collisionPadding={10}
          onOpenAutoFocus={(event) => {
            const target = (event.currentTarget as HTMLElement).querySelector<HTMLElement>(
              '.rdp-day_button[tabindex="0"],.months-grid button[aria-pressed="true"]',
            )
            if (target) {
              event.preventDefault()
              target.focus({ preventScroll: true })
            }
          }}
        >
          <CalendarPanel
            mode={mode}
            value={value}
            clearable={clearable}
            commit={(next) => {
              onChange(next)
              setOpen(false)
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function CalendarPanel({
  mode,
  value,
  clearable,
  commit,
}: {
  mode: DateMode
  value: string
  clearable?: boolean
  commit: (date: string) => void
}) {
  const [selected, select] = useState(() => (value ? parseISO(value) : undefined))
  const [cursor, move] = useState(() => startOfMonth(selected ?? new Date()))
  const [months, showMonths] = useState(mode === 'month')
  const [time, setTime] = useState(() => (value || localTime()).slice(11))
  const timed = mode === 'datetime'
  const timeError = useId()
  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  const step = months ? 12 : 1
  const unit = months ? 'year' : 'month'
  function choose(date: Date) {
    if (mode === 'month') commit(month(date))
    else if (timed) {
      select(date)
      move(startOfMonth(date))
      showMonths(false)
    } else commit(day(date))
  }
  return (
    <>
      <div className="calendar-header">
        <button
          type="button"
          className="icon-btn"
          aria-label={'Previous ' + unit}
          onClick={() => move(addMonths(cursor, -step))}
        >
          <ChevronLeft size={18} />
        </button>
        {mode === 'month' ? (
          <strong aria-live="polite">{format(cursor, 'yyyy')}</strong>
        ) : (
          <button
            type="button"
            className="calendar-caption"
            aria-expanded={months}
            onClick={() => showMonths(!months)}
          >
            <span aria-live="polite">{format(cursor, months ? 'yyyy' : 'MMMM yyyy')}</span>
            <ChevronRight className="select-chevron" size={16} />
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          aria-label={'Next ' + unit}
          onClick={() => move(addMonths(cursor, step))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      {months ? (
        <div className="months-grid">
          {Array.from({ length: 12 }, (_, index) => {
            const date = addMonths(startOfYear(cursor), index)
            return (
              <button
                type="button"
                key={index}
                aria-label={format(date, 'MMMM yyyy')}
                aria-pressed={!!selected && isSameMonth(selected, date)}
                onClick={() => {
                  if (mode === 'month') choose(date)
                  else {
                    move(date)
                    showMonths(false)
                  }
                }}
              >
                {format(date, 'MMM')}
              </button>
            )
          })}
        </div>
      ) : (
        <DayPicker
          mode="single"
          required
          selected={selected}
          onSelect={choose}
          month={cursor}
          onMonthChange={move}
          weekStartsOn={1}
          showOutsideDays
          fixedWeeks
          hideNavigation
          components={{ MonthCaption: () => <></> }}
          labels={{ labelDayButton: (date) => format(date, 'EEEE, MMMM d, yyyy') }}
        />
      )}
      {timed && !months && (
        <div className="calendar-time">
          <label>
            <Clock3 size={16} />
            Time (24h)
            <input
              type="text"
              aria-label="Time (24h)"
              placeholder="HH:mm"
              value={time}
              maxLength={5}
              aria-invalid={!validTime}
              aria-describedby={validTime ? undefined : timeError}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setTime(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (validTime && selected) commit(day(selected) + 'T' + time)
                }
              }}
            />
          </label>
          {!validTime && <FieldError id={timeError}>Use HH:mm from 00:00 to 23:59.</FieldError>}
        </div>
      )}
      <div className="calendar-footer">
        <button type="button" className="link" onClick={() => choose(new Date())}>
          {mode === 'month' ? 'This month' : 'Today'}
        </button>
        {clearable && (
          <button type="button" className="link" disabled={!value} onClick={() => commit('')}>
            Clear
          </button>
        )}
        {timed && !months && (
          <button
            type="button"
            className="btn primary"
            disabled={!selected || !validTime}
            onClick={() => selected && commit(day(selected) + 'T' + time)}
          >
            Done
          </button>
        )}
      </div>
    </>
  )
}
