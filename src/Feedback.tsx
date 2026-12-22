import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { Toaster, toast } from 'sonner'

export const notify = {
  success: (text: string) => toast.success(text, { id: 'success-' + text }),
  error: (text: string) => toast.error(text, { id: 'error-' + text, duration: 7500 }),
}

export function Notifications({ dark }: { dark: boolean }) {
  return (
    <Toaster
      theme={dark ? 'dark' : 'light'}
      position="top-center"
      offset={20}
      mobileOffset={14}
      gap={10}
      duration={3600}
      visibleToasts={2}
      closeButton
      icons={{
        success: <CircleCheck size={19} aria-hidden />,
        error: <CircleAlert size={19} aria-hidden />,
        warning: <TriangleAlert size={19} aria-hidden />,
        info: <Info size={19} aria-hidden />,
        close: <X size={16} aria-hidden />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: 'Dismiss notification',
        classNames: {
          toast: 'notification',
          icon: 'notification-icon',
          closeButton: 'notification-close',
        },
      }}
    />
  )
}

export function FieldError({ id, children }: { id: string; children?: ReactNode }) {
  if (!children) return null
  return (
    <span className="field-error" id={id} role="alert">
      <CircleAlert size={14} aria-hidden />
      <span>{children}</span>
    </span>
  )
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  const Icon = error ? CircleAlert : TriangleAlert
  return (
    <div className={error ? 'notice notice-error' : 'notice'} role={error ? 'alert' : 'status'}>
      <Icon size={17} aria-hidden />
      <div>{children}</div>
    </div>
  )
}
