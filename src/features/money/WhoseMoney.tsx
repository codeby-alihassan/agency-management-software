import { motion } from 'motion/react'
import type { Position } from '@/lib/types'
import { money } from '@/lib/money'
import { cn } from '@/lib/cn'

const parts = [
  { key: 'undistributed', label: 'Profit not yet split', color: 'var(--rupee)', help: 'Earned and still in the business. Yours to split when you decide.' },
  { key: 'owed_to_owners', label: 'Owed to owners', color: 'var(--saffron)', help: 'Already split, not paid out yet.' },
  { key: 'reserve', label: 'Reserve', color: 'var(--indigo)', help: 'Set aside on purpose. Not split.' },
  { key: 'borrowed', label: 'Borrowed', color: 'var(--khata)', help: 'Has to be paid back.' },
  { key: 'capital', label: 'Owners put in', color: 'var(--slate)', help: 'Money owners invested.' },
  { key: 'opening', label: 'Opening balance', color: 'var(--faint)', help: 'What was there when you started.' },
] as const

/** The cash, broken down by whose it is. Sum of parts = cash + credit given + advances. */
export function WhoseMoney({ position, compact, className }: { position: Position; compact?: boolean; className?: string }) {
  const rows = parts.map((p) => ({ ...p, value: position[p.key] })).filter((r) => r.value !== 0)
  const positive = rows.filter((r) => r.value > 0)
  const total = positive.reduce((s, r) => s + r.value, 0)
  const outside = [
    position.credit_given > 0 && { label: 'Lent out', value: position.credit_given },
    position.advances > 0 && { label: 'Owner advances', value: position.advances },
  ].filter(Boolean) as { label: string; value: number }[]

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {total > 0 && (
        <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Breakdown of whose money the cash is">
          {positive.map((r, i) => (
            <motion.div
              key={r.key}
              className="h-full first:rounded-l-full last:rounded-r-full"
              style={{ background: r.color }}
              initial={{ width: 0 }}
              animate={{ width: `${(r.value / total) * 100}%` }}
              transition={{ duration: 0.8, delay: 0.1 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
            />
          ))}
        </div>
      )}
      <ul className={cn('grid gap-x-6', compact ? 'gap-y-1.5' : 'gap-y-0 sm:grid-cols-2')}>
        {rows.map((r) => (
          <li key={r.key} className={cn('flex items-baseline justify-between gap-3', !compact && 'border-b border-rule py-2.5')}>
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="size-2 shrink-0 translate-y-[-1px] rounded-full" style={{ background: r.color }} />
              <span className="min-w-0">
                <span className={cn('block truncate', compact ? 'text-sm text-slate' : '')}>{r.label}</span>
                {!compact && <span className="block text-sm text-faint">{r.help}</span>}
              </span>
            </span>
            <span className={cn('num shrink-0 font-medium', r.value < 0 && 'text-khata', compact && 'text-sm')}>{money(r.value)}</span>
          </li>
        ))}
      </ul>
      {!compact && outside.length > 0 && (
        <p className="text-sm text-slate">
          Not in your accounts right now: {outside.map((o) => `${o.label.toLowerCase()} ${money(o.value)}`).join(', ')}.
        </p>
      )}
    </div>
  )
}
