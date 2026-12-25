import { Children, cloneElement, isValidElement, useId } from 'react'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

interface FieldWrapperProps {
  label?: string
  error?: string
  hint?: string
  required?: boolean
  className?: string
  children: React.ReactNode
}

const CONTROL_TYPES: unknown[] = ['input', 'select', 'textarea', Input, Select, Textarea]

type ControlProps = {
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-required'?: boolean
}

/**
 * Label + control + hint/error. When the only child is a form control, the
 * label is tied to it (htmlFor/id) and the hint or error is announced with it
 * (aria-describedby), so screen readers and getByLabelText find the field.
 */
export function FieldWrapper({ label, error, hint, required, className, children }: FieldWrapperProps) {
  const autoId = useId()
  const only = Children.count(children) === 1 ? Children.only(children) : null
  const control = isValidElement<ControlProps>(only) && CONTROL_TYPES.includes(only.type) ? only : null
  const controlId = control?.props.id ?? `${autoId}-control`
  const noteId = `${autoId}-note`
  const note = error || hint

  const field = control
    ? cloneElement(control, {
        id: controlId,
        'aria-describedby': [control.props['aria-describedby'], note ? noteId : null].filter(Boolean).join(' ') || undefined,
        'aria-invalid': control.props['aria-invalid'] ?? (error ? true : undefined),
        'aria-required': control.props['aria-required'] ?? (required || undefined),
      })
    : children

  return (
    <div className={cn('space-y-1', className)}>
      {label && (
        <label htmlFor={control ? controlId : undefined} className="block text-sm font-medium text-navy-700">
          {label}
          {required && <span className="text-error-500 ml-0.5" aria-hidden>*</span>}
        </label>
      )}
      {field}
      {hint && !error && <p id={noteId} className="text-xs text-navy-400">{hint}</p>}
      {error && (
        <p id={noteId} className="text-xs text-error-500" role="alert">{error}</p>
      )}
    </div>
  )
}
