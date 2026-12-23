import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

export function Field({ label, hint, error, children, className, htmlFor, aside }: {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  children: ReactNode
  className?: string
  htmlFor?: string
  aside?: ReactNode
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {(label || aside) && (
        <div className="flex items-baseline justify-between gap-2">
          {label && <label htmlFor={htmlFor} className="text-sm font-medium text-slate">{label}</label>}
          {aside}
        </div>
      )}
      {children}
      {error ? <p className="text-sm text-khata">{error}</p> : hint ? <p className="text-sm text-faint">{hint}</p> : null}
    </div>
  )
}

const control =
  'w-full rounded-lg border border-rule-strong bg-sheet px-3 text-base text-ink placeholder:text-faint transition-colors focus:border-indigo focus:outline-none focus:ring-3 focus:ring-indigo/15 disabled:opacity-60'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode; error?: ReactNode; wrap?: string }>(
  function Input({ label, hint, error, className, wrap, id, ...rest }, ref) {
    const auto = useId()
    const el = <input ref={ref} id={id ?? auto} className={cn(control, 'h-11', className)} aria-invalid={!!error || undefined} {...rest} />
    if (!label && !hint && !error) return el
    return <Field label={label} hint={hint} error={error} htmlFor={id ?? auto} className={wrap}>{el}</Field>
  },
)

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: ReactNode; hint?: ReactNode; wrap?: string }>(
  function Textarea({ label, hint, className, wrap, id, rows = 3, ...rest }, ref) {
    const auto = useId()
    const el = <textarea ref={ref} id={id ?? auto} rows={rows} className={cn(control, 'resize-y py-2.5 leading-relaxed', className)} {...rest} />
    if (!label && !hint) return el
    return <Field label={label} hint={hint} htmlFor={id ?? auto} className={wrap}>{el}</Field>
  },
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { label?: ReactNode; hint?: ReactNode; wrap?: string; placeholder?: string }>(
  function Select({ label, hint, className, wrap, id, children, placeholder, ...rest }, ref) {
    const auto = useId()
    const el = (
      <div className="relative">
        <select ref={ref} id={id ?? auto} className={cn(control, 'h-11 appearance-none pr-9', className)} {...rest}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
      </div>
    )
    if (!label && !hint) return el
    return <Field label={label} hint={hint} htmlFor={id ?? auto} className={wrap}>{el}</Field>
  },
)
