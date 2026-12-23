import { useState } from 'react'
import { money, moneyShort } from '@/lib/money'
import { format, monthLabel, parseISO } from '@/lib/dates'
import { cn } from '@/lib/cn'

/** Monthly sales vs expenses. Two series in a fixed order (sales left, expenses right), legend, hover tooltip. */
export function MonthBars({ data, height = 200 }: { data: { month: string; income: number; expenses: number }[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expenses]))
  const ticks = [0, 0.5, 1].map((t) => t * max)
  const h = hover != null ? data[hover] : null
  // long ranges: name about a dozen months, and say the year when the range spans more than one
  const step = Math.max(1, Math.ceil(data.length / 12))
  const years = data.length > 12 && data[0].month.slice(0, 4) !== data[data.length - 1].month.slice(0, 4)
  const tick = (m: string, i: number) => {
    if (i % step !== 0) return ''
    const name = monthLabel(m).slice(0, 3)
    return years && (i === 0 || m.endsWith('-01') || step >= 12) ? `${name} ’${m.slice(2, 4)}` : name
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4 text-sm text-slate">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: 'var(--chart-in)' }} />Sales</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: 'var(--chart-out)' }} />Expenses</span>
      </div>
      <div className="relative flex gap-2" style={{ height }}>
        <div className="flex flex-col justify-between pb-6 text-right text-2xs text-faint">
          {[...ticks].reverse().map((t, i) => <span key={i} className="num">{moneyShort(t)}</span>)}
        </div>
        <div className={cn('relative flex flex-1 items-end border-b border-rule pb-0', data.length > 24 ? 'gap-px' : 'gap-1')} onMouseLeave={() => setHover(null)}>
          {[0.5, 1].map((t) => <div key={t} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-rule" style={{ bottom: `calc(${t * 100}% - ${t * 24}px + 24px)` }} />)}
          {data.map((d, i) => (
            <button
              key={d.month}
              type="button"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onClick={() => setHover(i)}
              aria-label={`${monthLabel(d.month)}: sales ${money(d.income)}, expenses ${money(d.expenses)}`}
              className={cn('relative flex h-full flex-1 flex-col justify-end rounded-md outline-none', hover === i && 'bg-sunk/70')}
            >
              <div className="flex flex-1 items-end justify-center gap-[2px] px-[12%]">
                <div className="w-1/2 max-w-4 rounded-t-[4px]" style={{ height: `${(d.income / max) * 100}%`, minHeight: d.income ? 2 : 0, background: 'var(--chart-in)' }} />
                <div className="w-1/2 max-w-4 rounded-t-[4px]" style={{ height: `${(d.expenses / max) * 100}%`, minHeight: d.expenses ? 2 : 0, background: 'var(--chart-out)' }} />
              </div>
              <span className="mt-1.5 flex h-[18px] justify-center text-2xs whitespace-nowrap text-faint">{tick(d.month, i)}</span>
            </button>
          ))}
          {h && (
            <div className="pointer-events-none absolute top-0 z-10 rounded-lg border border-rule bg-sheet px-3 py-2 text-sm shadow-lift"
              style={{ left: `clamp(0px, calc(${((hover! + 0.5) / data.length) * 100}% - 80px), calc(100% - 170px))`, width: 170 }}>
              <p className="font-medium">{format(parseISO(`${h.month}-01`), 'MMMM yyyy')}</p>
              <p className="flex justify-between"><span className="text-slate">Sales</span><span className="num">{money(h.income)}</span></p>
              <p className="flex justify-between"><span className="text-slate">Expenses</span><span className="num">{money(h.expenses)}</span></p>
              <p className="flex justify-between border-t border-rule pt-1"><span className="text-slate">Profit</span><span className="num">{money(h.income - h.expenses)}</span></p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Ranked horizontal bars for one measure (single series, no legend). */
export function RankBars({ rows, series = 'out', total }: { rows: { name: string; amount: number; color?: string | null; sub?: string }[]; series?: 'in' | 'out'; total?: number }) {
  const max = Math.max(1, ...rows.map((r) => r.amount))
  const sum = total ?? rows.reduce((s, r) => s + r.amount, 0)
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.name} title={`${r.name}: ${money(r.amount)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{r.name}{r.sub && <span className="text-faint"> · {r.sub}</span>}</span>
            <span className="num shrink-0 font-medium">{money(r.amount)} <span className="text-faint">{sum ? Math.round((r.amount / sum) * 100) : 0}%</span></span>
          </div>
          <div className="h-2 rounded-full bg-sunk">
            <div className="h-full rounded-full" style={{ width: `${(r.amount / max) * 100}%`, background: series === 'in' ? 'var(--chart-in)' : 'var(--chart-out)' }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
