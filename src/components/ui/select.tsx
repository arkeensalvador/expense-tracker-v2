import type { Ref } from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronRight, ChevronUp, type LucideIcon } from 'lucide-react'

export type Choice = string | { value: string; label: string; icon?: LucideIcon }

export type SelectProps = {
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly Choice[]
  placeholder?: string
  icon?: LucideIcon
  variant?: 'default' | 'picker' | 'compact'
  align?: 'start' | 'end'
  required?: boolean
  invalid?: boolean
  errorId?: string
  onBlur?: () => void
  ref?: Ref<HTMLButtonElement>
}

export function Select({
  label,
  value,
  onChange,
  options,
  placeholder,
  icon: Icon,
  variant = 'default',
  align = 'start',
  required,
  invalid,
  errorId,
  onBlur,
  ref,
}: SelectProps) {
  const choices = options.map((option) =>
    typeof option === 'string' ? { value: option, label: option, icon: undefined } : option,
  )
  // Radix reserves the empty string for placeholders. Filters also use it for "All".
  const selected = choices.find((option) => option.value === value)
  const LeadingIcon = Icon ?? selected?.icon
  return (
    <SelectPrimitive.Root
      value={selected ? 'v:' + selected.value : ''}
      onValueChange={(key) => {
        if (key.startsWith('v:')) onChange(key.slice(2))
      }}
    >
      <SelectPrimitive.Trigger
        ref={ref}
        aria-label={label}
        aria-required={required}
        aria-invalid={invalid}
        aria-describedby={errorId}
        onBlur={onBlur}
        className={
          'control-trigger select-trigger ' +
          (variant === 'compact'
            ? 'picker small'
            : variant === 'picker'
              ? 'picker'
              : 'select-field')
        }
      >
        {LeadingIcon && <LeadingIcon size={17} aria-hidden />}
        <SelectPrimitive.Value placeholder={placeholder}>{selected?.label}</SelectPrimitive.Value>
        <SelectPrimitive.Icon asChild>
          <ChevronRight className="select-chevron" size={variant === 'compact' ? 14 : 16} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={10}
          align={align}
          className="select-menu"
          aria-label={label}
        >
          <SelectPrimitive.ScrollUpButton className="select-scroll">
            <ChevronUp size={16} />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="select-viewport">
            {choices.map(({ value: key, label: text, icon: ItemIcon }) => (
              <SelectPrimitive.Item
                key={key}
                value={'v:' + key}
                className="select-option"
                textValue={text}
              >
                {ItemIcon && <ItemIcon aria-hidden size={16} />}
                <SelectPrimitive.ItemText>{text}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="select-check">
                  <Check size={16} strokeWidth={2.3} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
            {!choices.length && <div className="muted p-3">No available options</div>}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="select-scroll">
            <ChevronDown size={16} />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}
