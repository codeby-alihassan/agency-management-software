import { useEffect, useId, useState } from 'react'
import { cn } from '@/lib/cn'
import { money, parseAmount, symbol, toInput } from '@/lib/money'

/** Large amount entry. Understands 25k, 2.5L, 1.2cr and commas. Value is minor units. */
export function AmountInput({ value, onChange, currency, label, autoFocus, tone, hint, size = 'lg', id }: {
  value: number | null
  onChange: (v: number | null) => void
  currency?: string
  label?: string
  autoFocus?: boolean
  tone?: 'in' | 'out' | 'neutral'
  hint?: string
  size?: 'lg' | 'md'
  id?: string
}) {
  const auto = useId()
  const [text, setText] = useState(() => toInput(value))
  useEffect(() => {
    // follow outside changes, but don't fight the user's typing
    if (parseAmount(text) !== value) setText(toInput(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const parsed = parseAmount(text)
  const invalid = text.trim() !== '' && parsed === null
  const shorthand = /[a-z]/i.test(text.replace(/^(rs|pkr)/i, ''))
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={id ?? auto} className="text-sm font-medium text-slate">{label}</label>}
      <div
        className={cn(
          'flex items-baseline gap-2 rounded-xl border bg-sheet px-4 transition-colors focus-within:border-indigo focus-within:ring-3 focus-within:ring-indigo/15',
          invalid ? 'border-khata' : 'border-rule-strong',
          size === 'lg' ? 'py-3' : 'py-2',
        )}
      >
        <span className={cn('font-medium text-faint', size === 'lg' ? 'text-xl' : 'text-base')}>{symbol(currency)}</span>
        <input
          id={id ?? auto}
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder="0"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            onChange(parseAmount(e.target.value))
          }}
          onBlur={() => parsed !== null && setText(toInput(parsed))}
          className={cn(
            'num min-w-0 flex-1 bg-transparent font-semibold tracking-tight outline-none placeholder:text-rule-strong',
            size === 'lg' ? 'text-3xl' : 'text-xl',
            tone === 'in' && 'text-rupee',
            tone === 'out' && 'text-khata',
          )}
        />
      </div>
      {invalid ? (
        <p className="text-sm text-khata">Type a number, like 25000, 25k or 2.5L</p>
      ) : shorthand && parsed !== null ? (
        <p className="num text-sm text-slate">{money(parsed, { currency })}</p>
      ) : hint ? (
        <p className="text-sm text-faint">{hint}</p>
      ) : null}
    </div>
  )
}
