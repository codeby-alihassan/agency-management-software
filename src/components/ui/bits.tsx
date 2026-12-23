import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { Switch as RSwitch } from 'radix-ui'
import { cn } from '@/lib/cn'
import { money } from '@/lib/money'

/**
 * Pick one of a few options, as a vertical list with a radio mark (the app lays everything out
 * vertically). Use for choices inside forms and settings, and for page filters that aren't in
 * the menu. `help` is an optional long-press help key for each option.
 */
export function ChoiceList<T extends string>({ value, onChange, options, className, label }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; hint?: ReactNode; icon?: ReactNode; count?: number; help?: string }[]
  className?: string
  label?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('ledger overflow-hidden rounded-2xl bg-sheet', className)}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            data-help={o.help}
            onClick={() => onChange(o.value)}
            className={cn('flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60', on && 'bg-sunk/40')}
          >
            {o.icon && <span className="shrink-0 text-slate [&>svg]:size-[18px]">{o.icon}</span>}
            <span className="min-w-0 flex-1">
              <span className={cn('block', on && 'font-medium')}>{o.label}</span>
              {o.hint && <span className="mt-0.5 block text-sm text-slate">{o.hint}</span>}
            </span>
            {o.count != null && o.count > 0 && <span className="num text-sm text-faint">{o.count}</span>}
            <span aria-hidden className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors', on ? 'border-indigo' : 'border-rule-strong')}>
              {on && <span className="size-2.5 rounded-full bg-indigo" />}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Old horizontal tabs. Don't use in new code: use the menu's sub-pages or ChoiceList. */
export function Segmented<T extends string>({ value, onChange, options, className, size = 'md' }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; count?: number }[]
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div role="tablist" className={cn('no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-sunk p-1', className)}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={on}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              'relative flex shrink-0 items-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-sm' : 'h-8 px-3 text-sm',
              on ? 'text-ink' : 'text-slate hover:text-ink',
            )}
          >
            {on && <motion.span layoutId={`seg-${options.map((x) => x.value).join()}`} className="absolute inset-0 rounded-lg bg-sheet shadow-sm" transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }} />}
            <span className="relative">{o.label}</span>
            {o.count != null && o.count > 0 && <span className="num relative text-xs text-faint">{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

const tones = {
  neutral: 'bg-sunk text-slate',
  in: 'bg-rupee-soft text-rupee',
  out: 'bg-khata-soft text-khata',
  warn: 'bg-saffron-soft text-saffron',
  info: 'bg-indigo-soft text-indigo',
  ink: 'bg-ink text-on-ink',
} as const
export type Tone = keyof typeof tones

export function Chip({ tone = 'neutral', children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: string }) {
  return (
    <span className={cn('inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full" style={{ background: dot }} />}
      {children}
    </span>
  )
}

export function initials(name?: string | null) {
  if (!name) return '?'
  const p = name.trim().split(/\s+/)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

export function Avatar({ name, color, size = 32, className }: { name?: string | null; color?: string | null; size?: number; className?: string }) {
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none', className)}
      style={{ width: size, height: size, background: color || '#5A6377', fontSize: size * 0.38 }}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

export function AvatarStack({ people, size = 24, max = 4 }: { people: { name?: string | null; color?: string | null }[]; size?: number; max?: number }) {
  const shown = people.slice(0, max)
  return (
    <span className="flex -space-x-1.5">
      {shown.map((p, i) => <Avatar key={i} name={p.name} color={p.color} size={size} className="ring-2 ring-sheet" />)}
      {people.length > max && <span className="num inline-flex items-center justify-center rounded-full bg-sunk text-2xs font-medium text-slate ring-2 ring-sheet" style={{ width: size, height: size }}>+{people.length - max}</span>}
    </span>
  )
}

export function Amount({ value, tone = 'auto', className, currency, sign, strike }: {
  value: number | null | undefined
  tone?: 'auto' | 'in' | 'out' | 'plain'
  className?: string
  currency?: string
  sign?: boolean
  strike?: boolean
}) {
  const t = tone === 'auto' ? ((value ?? 0) > 0 ? 'in' : (value ?? 0) < 0 ? 'out' : 'plain') : tone
  return (
    <span className={cn('num font-medium whitespace-nowrap', t === 'in' && 'text-rupee', t === 'out' && 'text-khata', strike && 'line-through opacity-50', className)}>
      {money(value, { currency, sign })}
    </span>
  )
}

export function Empty({ title, children, action, icon, className }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-start gap-2 rounded-2xl border border-dashed border-rule-strong px-5 py-8', className)}>
      {icon && <div className="mb-1 text-faint">{icon}</div>}
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-prose text-sm text-slate">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-sunk', className)} />
}

export function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="ledger rounded-2xl bg-sheet">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  )
}

export function Progress({ value, tone = 'ink', className, height = 6 }: { value: number; tone?: 'ink' | 'in' | 'warn' | 'out' | 'info'; className?: string; height?: number }) {
  const c = { ink: 'bg-ink', in: 'bg-rupee', warn: 'bg-saffron', out: 'bg-khata', info: 'bg-indigo' }[tone]
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-sunk', className)} style={{ height }} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div className={cn('h-full rounded-full', c)} initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  )
}

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1">
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-slate">{hint}</span>}
      </span>
      <RSwitch.Root
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className="relative mt-0.5 h-6 w-10 shrink-0 rounded-full bg-rule-strong transition-colors data-[state=checked]:bg-rupee disabled:opacity-50"
      >
        <RSwitch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[18px]" />
      </RSwitch.Root>
    </label>
  )
}

export function Section({ title, action, children, className, sub }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; sub?: ReactNode }) {
  return (
    <section className={cn('flex flex-col gap-3', className)}>
      {(title || action) && (
        <div className="flex items-end justify-between gap-3 px-1">
          <div>
            {title && <h2 className="text-base font-semibold tracking-tight">{title}</h2>}
            {sub && <p className="text-sm text-slate">{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-2xl bg-sheet', className)}>{children}</div>
}

export function Kv({ k, v, className }: { k: ReactNode; v: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-2', className)}>
      <span className="text-slate">{k}</span>
      <span className="text-right">{v}</span>
    </div>
  )
}
