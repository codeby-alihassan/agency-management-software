import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, Download, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { call } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced } from '@/lib/hooks'
import { money } from '@/lib/money'
import { day, dayLong, format, parseISO, today } from '@/lib/dates'
import { periodOptions, periodRange, type PeriodKey } from '@/lib/period'
import type { Txn, TxnKind } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { ChoiceList, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { Input } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { quick } from '@/app/quick'
import { accountTypes, kinds, LoadError, TxnRow, useParamChoice } from './shared'
import { TxnDetail } from './TxnDetail'

// ?group= comes from the menu (All entries, Money in, Money out, Moves); the rest from the Filter sheet.
type Group = 'all' | 'in' | 'out' | 'moves'
const groups = ['all', 'in', 'out', 'moves'] as const
const groupKinds: Record<Exclude<Group, 'all'>, TxnKind[]> = {
  in: ['income', 'loan_in', 'credit_back', 'owner_invest', 'opening'],
  out: ['expense', 'loan_repay', 'credit_out', 'owner_advance', 'capital_return', 'payout'],
  moves: ['transfer', 'reserve_add', 'reserve_release'],
}
const groupTitles: Record<Exclude<Group, 'all'>, string> = { in: 'Money in', out: 'Money out', moves: 'Moves' }

type Status = 'posted' | 'void' | 'all'
const statuses = ['posted', 'void', 'all'] as const

/** Everything the Filter sheet can set (and "Clear all" removes). ?group= and ?txn= stay. */
const FILTER_KEYS = ['kinds', 'account', 'category', 'owner', 'project', 'loan', 'from', 'to', 'status', 'q'] as const

type DateKey = 'any' | Exclude<PeriodKey, 'all'> | 'custom'
const datePeriods = periodOptions.filter((p) => p.value !== 'all') as { value: Exclude<PeriodKey, 'all'>; label: string }[]

type Page_ = { total: number; sum_in: number; sum_out: number; items: Txn[] }
const PAGE = 50
const isDate = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)

export default function History() {
  const { accounts, categories, owners, can, company } = useCompany()
  const [params, setParams] = useSearchParams()
  const [filtering, setFiltering] = useState(false)
  const [exporting, setExporting] = useState(false)

  const update = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const n = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v) n.set(k, v)
        else n.delete(k)
      }
      return n
    }, { replace: true })

  // ── search box, kept in the address as ?q= (typing writes it, a menu link clears it)
  const urlQ = params.get('q') ?? ''
  const [text, setText] = useState(urlQ)
  const typed = useDebounced(text.trim(), 300)
  const wrote = useRef(urlQ)
  useEffect(() => {
    if (typed === wrote.current) return
    wrote.current = typed
    update({ q: typed || null })
  }, [typed]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (urlQ === wrote.current) return
    wrote.current = urlQ
    setText(urlQ)
  }, [urlQ])

  // ── filters, all from the address
  const group = useParamChoice<Group>('group', groups, 'all')
  const status = useParamChoice<Status>('status', statuses, 'posted')
  const allowed = group === 'all' ? null : groupKinds[group]
  const picked = (params.get('kinds') ?? '').split(',').filter((k): k is TxnKind => Object.hasOwn(kinds, k) && (!allowed || allowed.includes(k as TxnKind)))
  const filters = {
    kinds: picked.length ? picked : allowed,
    account_id: params.get('account') || null,
    category_id: params.get('category') || null,
    owner_id: params.get('owner') || null,
    project_id: params.get('project') || null,
    loan_id: params.get('loan') || null,
    from: isDate(params.get('from')),
    to: isDate(params.get('to')),
    status: status === 'posted' ? null : status,
    q: urlQ.trim() || null,
  }

  const list = useInfiniteQuery({
    queryKey: ['list_transactions', filters],
    queryFn: ({ pageParam }) => call<Page_>('list_transactions', { ...filters, limit: PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (all.length * PAGE < last.total ? all.length * PAGE : undefined),
    placeholderData: keepPreviousData,
  })
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data])
  const head = list.data?.pages[0]

  const byDay = useMemo(() => {
    const m = new Map<string, Txn[]>()
    for (const t of items) m.set(t.txn_date, [...(m.get(t.txn_date) ?? []), t])
    return [...m.entries()]
  }, [items])

  const fy = company.fiscal_year_start
  const active: { key: string; label: string; value: string; clear: string[] }[] = [
    picked.length ? { key: 'kinds', label: 'Type', value: picked.map((k) => kinds[k].short).join(', '), clear: ['kinds'] } : null,
    filters.account_id ? { key: 'account', label: 'Account', value: accounts.find((a) => a.id === filters.account_id)?.name ?? 'One account', clear: ['account'] } : null,
    filters.category_id ? { key: 'category', label: 'Category', value: categories.find((c) => c.id === filters.category_id)?.name ?? 'One category', clear: ['category'] } : null,
    filters.owner_id ? { key: 'owner', label: 'Owner', value: owners.find((o) => o.id === filters.owner_id)?.name ?? 'One owner', clear: ['owner'] } : null,
    filters.project_id ? { key: 'project', label: 'Project', value: items.find((t) => t.project_id === filters.project_id)?.project_name ?? 'One project', clear: ['project'] } : null,
    filters.loan_id ? { key: 'loan', label: 'Loan', value: items.find((t) => t.loan_id === filters.loan_id)?.loan_party ?? 'One loan', clear: ['loan'] } : null,
    filters.from || filters.to ? { key: 'dates', label: 'Dates', value: datesText(filters.from, filters.to, fy), clear: ['from', 'to'] } : null,
    status !== 'posted' ? { key: 'status', label: 'Voided', value: status === 'void' ? 'Only voided entries' : 'Shown with the rest', clear: ['status'] } : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null)
  const filtered = active.length > 0 || !!filters.q
  const clearAll = () => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, null] as const)))

  const openId = params.get('txn')

  async function exportCsv() {
    setExporting(true)
    try {
      const all: Txn[] = []
      for (let off = 0; ; off += 500) {
        const pg = await call<Page_>('list_transactions', { ...filters, limit: 500, offset: off })
        all.push(...pg.items)
        if (pg.items.length < 500) break
      }
      const cols = ['number', 'txn_date', 'kind_label', 'title', 'category_name', 'base_amount', 'currency', 'amount', 'fx_rate', 'account_name', 'to_account_name', 'project_name', 'client_name', 'owner_name', 'loan_party', 'reference', 'notes', 'status', 'created_by_name']
      const esc = (v: unknown) => {
        const s = v == null ? '' : String(v)
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }
      const rows = all.map((t) => cols.map((c) => {
        const v = (t as unknown as Record<string, unknown>)[c]
        return esc(c === 'base_amount' || c === 'amount' ? Number(v) / 100 : v)
      }).join(','))
      const blob = new Blob([[cols.join(','), ...rows].join('\n')], { type: 'text/csv' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `money-${today()}.csv`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setExporting(false)
    }
  }

  const showIn = !!head && (head.sum_in !== 0 || group === 'in')
  const showOut = !!head && (head.sum_out !== 0 || group === 'out')

  return (
    <Page>
      <PageHeader
        title="Money history"
        actions={
          <>
            {can('finance.edit') && (
              <div className="hidden items-center gap-1.5 md:flex">
                <Button icon={<ArrowDownLeft className="size-4 text-rupee" />} data-help="money.sale" onClick={() => quick.open({ type: 'txn', kind: 'income' })}>Sale</Button>
                <Button icon={<ArrowUpRight className="size-4 text-khata" />} data-help="money.expense" onClick={() => quick.open({ type: 'txn', kind: 'expense' })}>Expense</Button>
                <Button variant="primary" icon={<Plus className="size-4" />} data-help="money.new" onClick={() => quick.open({ type: 'txn' })}>New entry</Button>
              </div>
            )}
            <IconButton label="Download these entries as a CSV file" data-help="money.export" disabled={exporting} onClick={exportCsv}>
              <Download className={cn('size-[18px]', exporting && 'animate-pulse')} />
            </IconButton>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
            <input
              type="search"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search description, note, amount"
              aria-label="Search entries"
              className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-9 pl-9 text-base placeholder:text-faint focus:border-indigo focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {text && (
              <button type="button" aria-label="Clear search" onClick={() => setText('')}
                className="absolute top-1/2 right-1.5 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-faint hover:bg-sunk hover:text-ink">
                <X className="size-4" />
              </button>
            )}
          </div>
          <Button icon={<SlidersHorizontal className="size-4" />} data-help="money.filter" onClick={() => setFiltering(true)}
            className={cn(active.length > 0 && 'border-ink')}>
            Filter
            {active.length > 0 && <span className="num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-xs text-on-ink">{active.length}</span>}
          </Button>
        </div>

        {active.length > 0 && (
          <Panel className="ledger overflow-hidden">
            {active.map((a) => (
              <div key={a.key} className="flex items-center gap-3 py-1 pr-1.5 pl-4">
                <span className="w-[4.5rem] shrink-0 text-sm text-slate">{a.label}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{a.value}</span>
                <IconButton size="sm" label={`Remove the ${a.label.toLowerCase()} filter`} onClick={() => update(Object.fromEntries(a.clear.map((k) => [k, null] as const)))}>
                  <X className="size-4" />
                </IconButton>
              </div>
            ))}
            {active.length > 1 && (
              <button type="button" onClick={clearAll} data-help="money.filter.clear"
                className="flex w-full items-center justify-center px-4 py-2.5 text-sm font-medium text-indigo transition-colors hover:bg-sunk/60">
                Clear all filters
              </button>
            )}
          </Panel>
        )}
      </div>

      {head && (
        <p className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 px-1 text-sm text-slate" data-help="money.history.totals">
          <span><span className="num font-medium text-ink">{head.total}</span> {head.total === 1 ? 'entry' : 'entries'}</span>
          {showIn && <span>In <span className="num font-medium text-rupee">{money(head.sum_in)}</span></span>}
          {showOut && <span>Out <span className="num font-medium text-khata">{money(head.sum_out)}</span></span>}
        </p>
      )}

      {list.isPending ? <RowsSkeleton rows={8} /> : list.isError && !items.length ? (
        <LoadError error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <Empty
          title={filtered ? 'No entries match' : group === 'all' ? 'No money entries yet' : `Nothing in ${groupTitles[group].toLowerCase()} yet`}
          action={filtered ? <Button onClick={clearAll}>Clear filters</Button> : can('finance.edit') && group === 'all' && <Button variant="primary" onClick={() => quick.open({ type: 'txn', kind: 'income' })}>Add your first sale</Button>}
        >
          {filtered ? 'Try removing a filter or changing the search.' : 'Add sales and expenses as they happen. They show here, newest first. Profit is only split when you decide.'}
        </Empty>
      ) : (
        <div className={cn('flex flex-col gap-5 transition-opacity', list.isPlaceholderData && 'opacity-60')}>
          {byDay.map(([d, ts]) => {
            const net = ts.filter((t) => t.status === 'posted').reduce((s, t) => s + (kinds[t.kind].dir === 'in' ? t.base_amount : kinds[t.kind].dir === 'out' ? -t.base_amount : 0), 0)
            return (
              <section key={d}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 px-1">
                  <h3 className="text-sm font-medium text-slate">{dayLong(d)}</h3>
                  <span className={cn('num text-sm', net > 0 ? 'text-rupee' : net < 0 ? 'text-khata' : 'text-faint')}>{money(net, { sign: true })}</span>
                </div>
                <Panel className="ledger overflow-hidden">
                  {ts.map((t) => <TxnRow key={t.id} t={t} showDate={false} onClick={() => update({ txn: t.id })} />)}
                </Panel>
              </section>
            )
          })}
          {list.hasNextPage && (
            <Button className="self-center" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>Show more</Button>
          )}
        </div>
      )}

      <FilterSheet
        open={filtering}
        onClose={() => setFiltering(false)}
        group={group}
        picked={picked}
        status={status}
        values={{ account: filters.account_id, category: filters.category_id, owner: filters.owner_id, from: filters.from, to: filters.to }}
        update={update}
        onClear={clearAll}
        anyActive={active.length > 0}
        total={list.isPlaceholderData ? undefined : head?.total}
        accounts={accounts}
        categories={categories}
        owners={owners}
        fy={fy}
      />
      <TxnDetail id={openId} onClose={() => update({ txn: null })} />
    </Page>
  )
}

/** "This month", "December 2026", "3 Dec to 18 Dec", "From 3 Dec". */
function datesText(from: string | null, to: string | null, fy: number) {
  const p = datePeriods.find((x) => {
    const r = periodRange(x.value, fy)
    return r.from === from && r.to === to
  })
  if (p) return p.label
  if (from && to) {
    const f = parseISO(from)
    const t = parseISO(to)
    const wholeMonth = f.getDate() === 1 && from.slice(0, 7) === to.slice(0, 7) && new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate() === t.getDate()
    if (wholeMonth) return format(f, 'MMMM yyyy')
    return from === to ? day(from) : `${day(from)} to ${day(to)}`
  }
  return from ? `From ${day(from)}` : `Until ${day(to)}`
}

type CompanyLists = Pick<ReturnType<typeof useCompany>, 'accounts' | 'categories' | 'owners'>

function FilterSheet({ open, onClose, group, picked, status, values, update, onClear, anyActive, total, accounts, categories, owners, fy }: CompanyLists & {
  open: boolean
  onClose: () => void
  group: Group
  picked: TxnKind[]
  status: Status
  values: { account: string | null; category: string | null; owner: string | null; from: string | null; to: string | null }
  update: (patch: Record<string, string | null>) => void
  onClear: () => void
  anyActive: boolean
  total?: number
  fy: number
}) {
  const [section, setSection] = useState<string | null>(null)
  const [custom, setCustom] = useState(false)
  // every time it opens: all lines folded, showing what is set
  useEffect(() => {
    if (!open) return
    setSection(null)
    setCustom(false)
  }, [open])
  const toggle = (id: string) => setSection((s) => (s === id ? null : id))
  const choose = (patch: Record<string, string | null>) => {
    update(patch)
    setSection(null)
  }

  const typeGroups: Exclude<Group, 'all'>[] = group === 'all' ? ['in', 'out', 'moves'] : [group]
  const cats = categories
    .filter((c) => c.kind !== 'idea' && (group === 'all' || (group === 'in' ? c.kind === 'income' : c.kind === 'expense')))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'income' ? -1 : 1))
  const dateKey: DateKey = !values.from && !values.to
    ? 'any'
    : datePeriods.find((p) => {
      const r = periodRange(p.value, fy)
      return r.from === values.from && r.to === values.to
    })?.value ?? 'custom'
  const shownDateKey: DateKey = custom ? 'custom' : dateKey
  const setKinds = (next: TxnKind[]) => update({ kinds: next.length ? next.join(',') : null })

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title="Filter entries"
      askOwner={false}
      description="Changes show straight away. Tap a line to change it."
      footer={
        <div className="flex gap-2">
          {anyActive && <Button variant="quiet" size="lg" data-help="money.filter.clear" onClick={onClear}>Clear all</Button>}
          <Button variant="primary" size="lg" className="flex-1" onClick={onClose}>
            {total == null ? 'Show entries' : total === 1 ? 'Show 1 entry' : `Show ${total} entries`}
          </Button>
        </div>
      }
    >
      <div className="ledger overflow-hidden rounded-2xl bg-sheet">
        <FilterSection id="type" title="Type of entry" summary={picked.length ? picked.map((k) => kinds[k].short).join(', ') : 'All types'} set={picked.length > 0} open={section === 'type'} onToggle={() => toggle('type')}>
          <div className="ledger">
            <CheckRow on={picked.length === 0} round label="All types" onClick={() => setKinds([])} />
            {typeGroups.map((g) => (
              <div key={g}>
                {group === 'all' && <p className="px-4 pt-3 pb-1 text-xs font-semibold text-faint">{groupTitles[g]}</p>}
                <div className="ledger">
                  {groupKinds[g].map((k) => {
                    const m = kinds[k]
                    const on = picked.includes(k)
                    return (
                      <CheckRow key={k} on={on} help={`money.kind.${k}`} label={m.label}
                        icon={<m.icon className={cn('size-[18px]', m.dir === 'in' ? 'text-rupee' : m.dir === 'out' ? 'text-khata' : 'text-slate')} />}
                        onClick={() => setKinds(on ? picked.filter((x) => x !== k) : [...picked, k])} />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </FilterSection>

        <FilterSection id="account" title="Account" summary={accounts.find((a) => a.id === values.account)?.name ?? 'All accounts'} set={!!values.account} open={section === 'account'} onToggle={() => toggle('account')}>
          <ChoiceList<string>
            label="Account"
            className="rounded-none bg-transparent"
            value={values.account ?? ''}
            onChange={(v) => choose({ account: v || null })}
            options={[
              { value: '', label: 'All accounts' },
              ...accounts.map((a) => ({ value: a.id, label: a.name, hint: a.is_archived ? 'Archived' : accountTypes[a.type] })),
            ]}
          />
        </FilterSection>

        {group !== 'moves' && cats.length > 0 && (
          <FilterSection id="category" title="Category" summary={categories.find((c) => c.id === values.category)?.name ?? 'All categories'} set={!!values.category} open={section === 'category'} onToggle={() => toggle('category')}>
            <ChoiceList<string>
              label="Category"
              className="rounded-none bg-transparent"
              value={values.category ?? ''}
              onChange={(v) => choose({ category: v || null })}
              options={[
                { value: '', label: 'All categories' },
                ...cats.map((c) => ({
                  value: c.id,
                  label: c.name,
                  hint: [group === 'all' && (c.kind === 'income' ? 'Sales' : 'Expenses'), c.is_archived && 'Archived'].filter(Boolean).join(' · ') || undefined,
                  icon: <span className="block size-2.5 rounded-full" style={{ background: c.color }} />,
                })),
              ]}
            />
          </FilterSection>
        )}

        {group !== 'moves' && owners.length > 0 && (
          <FilterSection id="owner" title="Owner" summary={owners.find((o) => o.id === values.owner)?.name ?? 'All owners'} set={!!values.owner} open={section === 'owner'} onToggle={() => toggle('owner')}>
            <ChoiceList<string>
              label="Owner"
              className="rounded-none bg-transparent"
              value={values.owner ?? ''}
              onChange={(v) => choose({ owner: v || null })}
              options={[
                { value: '', label: 'All owners' },
                ...owners.map((o) => ({ value: o.id, label: o.name, hint: o.status === 'active' ? undefined : 'Former owner' })),
              ]}
            />
          </FilterSection>
        )}

        <FilterSection id="dates" title="Dates" summary={values.from || values.to ? datesText(values.from, values.to, fy) : 'Any time'} set={!!(values.from || values.to)} open={section === 'dates'} onToggle={() => toggle('dates')}>
          <ChoiceList<DateKey>
            label="Dates"
            className="rounded-none bg-transparent"
            value={shownDateKey}
            onChange={(v) => {
              if (v === 'custom') {
                setCustom(true)
                return
              }
              setCustom(false)
              if (v === 'any') choose({ from: null, to: null })
              else {
                const r = periodRange(v, fy)
                choose({ from: r.from ?? null, to: r.to ?? null })
              }
            }}
            options={[
              { value: 'any', label: 'Any time' },
              ...datePeriods.map((p) => ({ value: p.value, label: p.label, hint: rangeHint(p.value, fy) })),
              { value: 'custom', label: 'Choose dates' },
            ]}
          />
          {shownDateKey === 'custom' && (
            <div className="flex flex-col gap-3 px-4 pt-2 pb-2">
              <Input label="From" type="date" value={values.from ?? ''} max={values.to ?? undefined} onChange={(e) => update({ from: e.target.value || null })} />
              <Input label="To" type="date" value={values.to ?? ''} min={values.from ?? undefined} onChange={(e) => update({ to: e.target.value || null })} />
            </div>
          )}
        </FilterSection>

        <FilterSection id="status" title="Voided entries" summary={status === 'posted' ? 'Hidden' : status === 'void' ? 'Only voided entries' : 'Shown with the rest'} set={status !== 'posted'} open={section === 'status'} onToggle={() => toggle('status')}>
          <ChoiceList<Status>
            label="Voided entries"
            className="rounded-none bg-transparent"
            value={status}
            onChange={(v) => choose({ status: v === 'posted' ? null : v })}
            options={[
              { value: 'posted', label: 'Hide voided entries', hint: 'The normal view. Voided entries no longer count.' },
              { value: 'void', label: 'Only voided entries', hint: 'Entries someone cancelled, and why' },
              { value: 'all', label: 'Show everything', hint: 'Normal and voided entries together' },
            ]}
          />
        </FilterSection>
      </div>
    </Sheet>
  )
}

function rangeHint(key: Exclude<PeriodKey, 'all'>, fy: number) {
  const r = periodRange(key, fy)
  return r.from && r.to ? `${day(r.from)} to ${day(r.to)}` : undefined
}

function FilterSection({ id, title, summary, set, open, onToggle, children }: {
  id: string
  title: string
  summary: string
  set: boolean
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <div>
      <button type="button" data-help={`money.filter.${id}`} aria-expanded={open} onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-sunk/60">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          <span className={cn('block truncate text-sm', set ? 'font-medium text-indigo' : 'text-slate')}>{summary}</span>
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-faint transition-transform duration-200', open && 'rotate-180')} aria-hidden />
      </button>
      {open && <div className="border-t border-rule bg-sunk/40 pl-3">{children}</div>}
    </div>
  )
}

/** A tick-box line for picking several types at once ("round" draws a radio, for "All types"). */
function CheckRow({ on, label, icon, help, round, onClick }: { on: boolean; label: string; icon?: ReactNode; help?: string; round?: boolean; onClick: () => void }) {
  return (
    <button type="button" role={round ? 'radio' : 'checkbox'} aria-checked={on} data-help={help} onClick={onClick}
      className={cn('flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60', on && 'bg-sunk/40')}>
      {icon && <span className="shrink-0">{icon}</span>}
      <span className={cn('min-w-0 flex-1', on && 'font-medium')}>{label}</span>
      {round ? (
        <span aria-hidden className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors', on ? 'border-indigo' : 'border-rule-strong')}>
          {on && <span className="size-2.5 rounded-full bg-indigo" />}
        </span>
      ) : (
        <span aria-hidden className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors', on ? 'border-indigo bg-indigo text-on-ink' : 'border-rule-strong')}>
          {on && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      )}
    </button>
  )
}
