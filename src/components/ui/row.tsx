import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'

/** One ledger line. Use inside a `.ledger` container so lines get hairlines between them. */
export function Row({ lead, title, meta, trail, sub, to, onClick, className, chevron, muted }: {
  lead?: ReactNode
  title: ReactNode
  meta?: ReactNode
  trail?: ReactNode
  sub?: ReactNode
  to?: string
  onClick?: () => void
  className?: string
  chevron?: boolean
  muted?: boolean
}) {
  const inner = (
    <>
      {lead && <div className="shrink-0">{lead}</div>}
      <div className="min-w-0 flex-1">
        <div className={cn('truncate font-medium', muted && 'text-slate line-through decoration-faint')}>{title}</div>
        {meta && <div className="mt-0.5 truncate text-sm text-slate">{meta}</div>}
      </div>
      {(trail || sub) && (
        <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
          {trail}
          {sub && <div className="text-xs text-faint">{sub}</div>}
        </div>
      )}
      {chevron && <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />}
    </>
  )
  const cls = cn('flex w-full items-center gap-3 px-4 py-3 text-left', (to || onClick) && 'transition-colors hover:bg-sunk/60 active:bg-sunk', className)
  if (to) return <Link to={to} className={cls}>{inner}</Link>
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{inner}</button>
  return <div className={cls}>{inner}</div>
}

export function Dot({ color, className }: { color?: string | null; className?: string }) {
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', className)} style={{ background: color ?? 'var(--faint)' }} />
}

export function IconBadge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'in' | 'out' | 'warn' | 'info' | 'ink'; className?: string }) {
  const t = {
    neutral: 'bg-sunk text-slate',
    in: 'bg-rupee-soft text-rupee',
    out: 'bg-khata-soft text-khata',
    warn: 'bg-saffron-soft text-saffron',
    info: 'bg-indigo-soft text-indigo',
    ink: 'bg-ink text-on-ink',
  }[tone]
  return <span className={cn('inline-flex size-9 items-center justify-center rounded-full [&>svg]:size-[18px]', t, className)}>{children}</span>
}
