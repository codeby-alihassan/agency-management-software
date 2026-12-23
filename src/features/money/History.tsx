import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Download, Search, X } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { call } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced } from '@/lib/hooks'
import { money } from '@/lib/money'
import { dayLong, today } from '@/lib/dates'
import type { Txn, TxnKind } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Empty, Panel, RowsSkeleton, Segmented } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { MoneyNav, TxnRow, kinds } from './shared'
import { TxnDetail } from './TxnDetail'

type Group = 'all' | 'in' | 'out' | 'moves'
const groupKinds: Record<Group, TxnKind[] | null> = {
  all: null,
  in: ['income', 'loan_in', 'credit_back', 'owner_invest', 'opening'],
  out: ['expense', 'loan_repay', 'credit_out', 'owner_advance', 'capital_return', 'payout'],
  moves: ['transfer', 'reserve_add', 'reserve_release'],
}
type Page_ = { total: number; sum_in: number; sum_out: number; items: Txn[] }
const PAGE = 50

export default function History() {
  const { accounts, categories, owners } = useCompany()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = useDebounced(text.trim(), 300)
  const group = (params.get('group') as Group) ?? 'all'
  const explicitKinds = params.get('kinds')?.split(',').filter(Boolean) as TxnKind[] | undefined
  const filters = {
    kinds: explicitKinds?.length ? explicitKinds : groupKinds[group],
    account_id: params.get('account') || null,
    category_id: params.get('category') || null,
    owner_id: params.get('owner') || null,
    project_id: params.get('project') || null,
    loan_id: params.get('loan') || null,
    from: params.get('from') || null,
    to: params.get('to') || null,
    status: params.get('status') || null,
    q: q || null,
  }
  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(params)
    if (v) n.set(k, v)
    else n.delete(k)
    if (k === 'group') n.delete('kinds')
    setParams(n, { replace: true })
  }

  const list = useInfiniteQuery({
    queryKey: ['list_transactions', filters],
    queryFn: ({ pageParam }) => call<Page_>('list_transactions', { ...filters, limit: PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (all.length * PAGE < last.total ? all.length * PAGE : undefined),
  })
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data])
  const head = list.data?.pages[0]

  const byDay = useMemo(() => {
    const m = new Map<string, Txn[]>()
    for (const t of items) m.set(t.txn_date, [...(m.get(t.txn_date) ?? []), t])
    return [...m.entries()]
  }, [items])

  const openId = params.get('txn')
  const active = [
    filters.account_id && { k: 'account', label: accounts.find((a) => a.id === filters.account_id)?.name ?? 'Account' },
    filters.category_id && { k: 'category', label: categories.find((c) => c.id === filters.category_id)?.name ?? 'Category' },
    filters.owner_id && { k: 'owner', label: owners.find((o) => o.id === filters.owner_id)?.name ?? 'Owner' },
    filters.project_id && { k: 'project', label: 'This project' },
    filters.loan_id && { k: 'loan', label: 'This loan' },
    explicitKinds?.length && { k: 'kinds', label: explicitKinds.map((k) => kinds[k]?.short).join(', ') },
    (filters.from || filters.to) && { k: 'dates', label: `${filters.from ?? '…'} to ${filters.to ?? '…'}` },
    filters.status && { k: 'status', label: filters.status === 'void' ? 'Voided' : 'Posted' },
  ].filter(Boolean) as { k: string; label: string }[]

  async function exportCsv() {
    const all: Page_ = { total: 0, sum_in: 0, sum_out: 0, items: [] }
    for (let off = 0; ; off += 500) {
      const pg = await call<Page_>('list_transactions', { ...filters, limit: 500, offset: off })
      all.items.push(...pg.items)
      if (pg.items.length < 500) break
    }
    const cols = ['number', 'txn_date', 'kind_label', 'title', 'category_name', 'base_amount', 'currency', 'amount', 'fx_rate', 'account_name', 'to_account_name', 'project_name', 'client_name', 'owner_name', 'loan_party', 'reference', 'notes', 'status', 'created_by_name']
    const esc = (v: unknown) => {
      const s = v == null ? '' : String(v)
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const rows = all.items.map((t) => cols.map((c) => {
      const v = (t as unknown as Record<string, unknown>)[c]
      return esc(c === 'base_amount' || c === 'amount' ? Number(v) / 100 : v)
    }).join(','))
    const blob = new Blob([[cols.join(','), ...rows].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `money-${today()}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <Page>
      <PageHeader title="Money history" actions={<Button size="sm" variant="quiet" icon={<Download className="size-4" />} onClick={exportCsv}>CSV</Button>} />
      <MoneyNav />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Segmented<Group>
            value={explicitKinds?.length ? ('' as Group) : group}
            onChange={(v) => set('group', v === 'all' ? null : v)}
            options={[{ value: 'all', label: 'All' }, { value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out' }, { value: 'moves', label: 'Moves' }]}
          />
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search description, note, reference, amount"
              className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 text-base placeholder:text-faint focus:border-indigo focus:outline-none" />
          </div>
        </div>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          <FilterSelect label="Account" value={filters.account_id} onChange={(v) => set('account', v)} options={accounts.map((a) => [a.id, a.name])} />
          <FilterSelect label="Category" value={filters.category_id} onChange={(v) => set('category', v)} options={categories.filter((c) => c.kind !== 'idea').map((c) => [c.id, `${c.name} (${c.kind === 'income' ? 'in' : 'out'})`])} />
          <FilterSelect label="Owner" value={filters.owner_id} onChange={(v) => set('owner', v)} options={owners.map((o) => [o.id, o.name])} />
          <input type="month" aria-label="Month" value={filters.from?.slice(0, 7) ?? ''} onChange={(e) => {
            const v = e.target.value
            const n = new URLSearchParams(params)
            if (v) {
              const [y, m] = v.split('-').map(Number)
              n.set('from', `${v}-01`)
              n.set('to', `${v}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`)
            } else { n.delete('from'); n.delete('to') }
            setParams(n, { replace: true })
          }} className="h-9 shrink-0 rounded-full border border-rule-strong bg-sheet px-3 text-sm" />
          <FilterSelect label="Status" value={filters.status} onChange={(v) => set('status', v)} options={[['posted', 'Posted'], ['void', 'Voided']]} />
        </div>
        {active.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {active.map((a) => (
              <button key={a.k} type="button" onClick={() => {
                const n = new URLSearchParams(params)
                if (a.k === 'dates') { n.delete('from'); n.delete('to') } else n.delete(a.k)
                setParams(n, { replace: true })
              }} className="flex h-7 items-center gap-1 rounded-full bg-ink pr-2 pl-3 text-sm text-on-ink">
                {a.label} <X className="size-3.5" />
              </button>
            ))}
            <button type="button" className="text-sm text-slate underline" onClick={() => setParams(new URLSearchParams(), { replace: true })}>Clear all</button>
          </div>
        )}
      </div>

      {head && (
        <div className="mb-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 px-1 text-sm text-slate">
          <span><span className="num font-medium text-ink">{head.total}</span> entries</span>
          <span>In <span className="num font-medium text-rupee">{money(head.sum_in)}</span></span>
          <span>Out <span className="num font-medium text-khata">{money(head.sum_out)}</span></span>
        </div>
      )}

      {list.isPending ? <RowsSkeleton rows={8} /> : items.length === 0 ? (
        <Empty title={active.length || q ? 'No entries match these filters' : 'No money entries yet'}>
          {active.length || q ? 'Try clearing a filter.' : 'Entries you add appear here, newest first.'}
        </Empty>
      ) : (
        <div className="flex flex-col gap-5">
          {byDay.map(([d, ts]) => {
            const net = ts.filter((t) => t.status === 'posted').reduce((s, t) => s + (kinds[t.kind].dir === 'in' ? t.base_amount : kinds[t.kind].dir === 'out' ? -t.base_amount : 0), 0)
            return (
              <section key={d}>
                <div className="mb-1.5 flex items-baseline justify-between px-1">
                  <h3 className="text-sm font-medium text-slate">{dayLong(d)}</h3>
                  <span className={cn('num text-sm', net > 0 ? 'text-rupee' : net < 0 ? 'text-khata' : 'text-faint')}>{money(net, { sign: true })}</span>
                </div>
                <Panel className="ledger overflow-hidden">
                  {ts.map((t) => <TxnRow key={t.id} t={t} showDate={false} onClick={() => set('txn', t.id)} />)}
                </Panel>
              </section>
            )
          })}
          {list.hasNextPage && (
            <Button className="self-center" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>Show more</Button>
          )}
        </div>
      )}

      <TxnDetail id={openId} onClose={() => set('txn', null)} />
      <p className="sr-only"><Link to="/money">Back to money</Link></p>
    </Page>
  )
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string | null; onChange: (v: string | null) => void; options: [string, string][] }) {
  return (
    <select
      aria-label={label}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value || null)}
      className={cn('h-9 shrink-0 rounded-full border px-3 pr-7 text-sm', value ? 'border-ink bg-ink text-on-ink' : 'border-rule-strong bg-sheet text-ink')}
    >
      <option value="">{label}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}
