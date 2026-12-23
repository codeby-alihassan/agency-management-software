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

/**
 * The cash, broken down by whose it is, one line under another. The parts add up to the cash plus
 * money that is out with someone else (credit given and owner advances), which is listed last.
 */
export function WhoseMoney({ position, className }: { position: Position; className?: string }) {
  const rows = parts.map((p) => ({ ...p, value: position[p.key] })).filter((r) => r.value !== 0)
  const positive = rows.filter((r) => r.value > 0)
  const total = positive.reduce((s, r) => s + r.value, 0)
  const outside = [
    position.credit_given > 0 && { key: 'lent', label: 'Lent out', value: position.credit_given },
    position.advances > 0 && { key: 'advances', label: 'Owner advances', value: position.advances },
  ].filter(Boolean) as { key: string; label: string; value: number }[]

  if (!rows.length) return <p className={cn('text-sm text-slate', className)}>Nothing to show yet. Add your first entries and this fills in.</p>

  return (
    <div className={cn('flex flex-col gap-4', className)}>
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
      <ul className="ledger -my-1">
        {rows.map((r) => (
          <li key={r.key} data-help={`money.whose.${r.key}`} className="flex items-start justify-between gap-4 py-3">
            <span className="flex min-w-0 items-start gap-2.5">
              <span className="mt-[7px] size-2 shrink-0 rounded-full" style={{ background: r.color }} />
              <span className="min-w-0">
                <span className="block">{r.label}</span>
                <span className="block text-sm text-faint">{r.help}</span>
              </span>
            </span>
            <span className={cn('num shrink-0 font-medium', r.value < 0 && 'text-khata')}>{money(r.value)}</span>
          </li>
        ))}
      </ul>
      {outside.length > 0 && (
        <div className="rounded-xl bg-sunk/60 px-4 py-3" data-help="money.whose.outside">
          <p className="text-sm font-medium">Not in your accounts right now</p>
          <p className="text-sm text-slate">Counted above, but the money is with someone else.</p>
          <ul className="mt-2 flex flex-col gap-1">
            {outside.map((o) => (
              <li key={o.key} className="flex items-baseline justify-between gap-4 text-sm">
                <span className="text-slate">{o.label}</span>
                <span className="num font-medium">{money(o.value)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
