import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ChevronDown, Info } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { call, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { money, splitByPct, pct } from '@/lib/money'
import { day } from '@/lib/dates'
import type { Distribution, Project, Txn } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Avatar, Empty, Panel, Segmented, Skeleton } from '@/components/ui/bits'
import { Input, Select, Textarea } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'
import { cn } from '@/lib/cn'
import { txnTitle } from './shared'

type Scope = 'all' | 'period' | 'project'
interface Preview {
  items: (Txn & { signed: number })[]
  default_reserve_pct: number
  requires_approval: boolean
  project_override: boolean
  owners: { owner_id: string; name: string; color: string; pct: number; advance: number }[]
}
interface ShareRow { owner_id: string; pct: number; share: number; deduct: number; touched: boolean }

export default function DistributionWizard() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const { can, members } = useCompany()
  const [scope, setScope] = useState<Scope>((params.get('project') ? 'project' : 'all'))
  const [projectId, setProjectId] = useState(params.get('project') ?? '')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const previewArgs = scope === 'project' ? (projectId ? { scope, project_id: projectId } : null) : scope === 'period' ? (from && to ? { scope, from, to } : null) : { scope }
  const preview = useApi<Preview>('distribution_preview', previewArgs)
  const projects = useApi<Project[]>('list_projects', scope === 'project' ? {} : null)
  const data = preview.data

  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [showItems, setShowItems] = useState(false)
  const [reserve, setReserve] = useState<number | null>(null)
  const [rows, setRows] = useState<ShareRow[]>([])
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const included = useMemo(() => (data?.items ?? []).filter((i) => !excluded.has(i.id)), [data, excluded])
  const income = included.filter((i) => i.kind === 'income').reduce((s, i) => s + i.base_amount, 0)
  const expenses = included.filter((i) => i.kind === 'expense').reduce((s, i) => s + i.base_amount, 0)
  const adjustments = included.filter((i) => i.kind === 'reserve_add' || i.kind === 'reserve_release').reduce((s, i) => s + i.signed, 0)
  const net = income - expenses + adjustments
  const res = reserve ?? 0
  const distributable = net - res

  // reset when the scope's data changes
  useEffect(() => {
    if (!data) return
    setExcluded(new Set())
  }, [data])
  // default reserve and default split follow the net until the person edits them
  const [reserveTouched, setReserveTouched] = useState(false)
  useEffect(() => {
    if (!data || reserveTouched) return
    setReserve(Math.max(0, Math.round((net * (data.default_reserve_pct ?? 0)) / 100)))
  }, [data, net, reserveTouched])
  useEffect(() => {
    if (!data) return
    setRows((prev) => {
      const pcts = data.owners.map((o) => prev.find((r) => r.owner_id === o.owner_id)?.pct ?? Number(o.pct))
      const auto = splitByPct(Math.max(0, distributable), pcts)
      return data.owners.map((o, i) => {
        const old = prev.find((r) => r.owner_id === o.owner_id)
        const share = old?.touched ? old.share : auto[i]
        return { owner_id: o.owner_id, pct: pcts[i], share, deduct: Math.min(o.advance, share, old?.deduct ?? o.advance), touched: old?.touched ?? false }
      })
    })
  }, [data, distributable])

  const assigned = rows.reduce((s, r) => s + r.share, 0)
  const left = distributable - assigned
  const pctTotal = rows.reduce((s, r) => s + Number(r.pct), 0)
  const ownerMembers = members.filter((m) => m.owner_id && m.status === 'active').length
  const needsApproval = !!data?.requires_approval && ownerMembers > 1

  function setPct(i: number, v: number) {
    setRows((rs) => {
      const pcts = rs.map((r, j) => (j === i ? v : Number(r.pct)))
      const auto = splitByPct(Math.max(0, distributable), pcts)
      return rs.map((r, j) => ({ ...r, pct: pcts[j], share: auto[j], touched: false, deduct: Math.min(r.deduct, auto[j]) }))
    })
  }
  function setShare(i: number, v: number) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, share: v, touched: true, deduct: Math.min(r.deduct, v) } : r)))
  }
  function resetSplit() {
    setRows((rs) => {
      const auto = splitByPct(Math.max(0, distributable), rs.map((r) => Number(r.pct)))
      return rs.map((r, j) => ({ ...r, share: auto[j], touched: false }))
    })
  }

  async function submit() {
    setError(null)
    if (net <= 0) return setError('There is no profit to split in the selected entries.')
    if (res < 0 || res > net) return setError('Reserve must be between zero and the profit.')
    if (left !== 0) return setError(`${money(Math.abs(left))} is ${left > 0 ? 'not given to anyone yet' : 'more than the profit'}. Adjust the shares so nothing is left over.`)
    setBusy(true)
    try {
      const d = await call<Distribution>('create_distribution', {
        scope, project_id: scope === 'project' ? projectId : null, from: scope === 'period' ? from : null, to: scope === 'period' ? to : null,
        item_ids: included.map((i) => i.id), reserve_amount: res, title: title.trim() || null, notes: notes.trim() || null,
        shares: rows.map((r) => ({ owner_id: r.owner_id, pct: r.touched && distributable > 0 ? Math.round((r.share / distributable) * 10000) / 100 : r.pct, share: r.share, advance_deducted: r.deduct })),
      })
      await qc.invalidateQueries()
      toast.success(d.status === 'pending' ? 'Sent to the other owners for approval' : 'Profit split saved')
      nav(`/money/distributions/${d.id}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!can('finance.distribute')) {
    return <Page width="narrow"><PageHeader title="Split profit" back="/money/distributions" /><Empty title="Only owners with permission to distribute can split profit" /></Page>
  }

  return (
    <Page width="narrow">
      <PageHeader title="Split profit" back="/money/distributions" sub="Nothing is moved until you confirm. Every number below can be changed." />

      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Which money?</h2>
          <Segmented<Scope> value={scope} onChange={setScope} options={[
            { value: 'all', label: 'Everything not split yet' },
            { value: 'period', label: 'Dates' },
            { value: 'project', label: 'One project' },
          ]} />
          {scope === 'period' && (
            <div className="grid grid-cols-2 gap-3">
              <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          )}
          {scope === 'project' && (
            <Select label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)} placeholder="Choose a project">
              {(projects.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}
        </section>

        {!previewArgs ? null : !data ? <Skeleton className="h-48" /> : data.items.length === 0 ? (
          <Empty title="Nothing to split here">Every sale and expense in this range is already part of an earlier split.</Empty>
        ) : (
          <>
            <Panel className="p-5">
              <div className="flex flex-col gap-1.5">
                <Line label={`Sales (${included.filter((i) => i.kind === 'income').length})`} value={income} />
                <Line label={`Expenses (${included.filter((i) => i.kind === 'expense').length})`} value={-expenses} />
                {adjustments !== 0 && <Line label="Reserve moves" value={adjustments} />}
                <div className="mt-2 flex items-baseline justify-between border-t border-rule pt-3">
                  <span className="font-semibold">Profit to split</span>
                  <span className={cn('num text-2xl font-semibold', net < 0 && 'text-khata')}>{money(net)}</span>
                </div>
              </div>
              <button type="button" onClick={() => setShowItems(!showItems)} className="mt-3 flex items-center gap-1 text-sm font-medium text-indigo">
                <ChevronDown className={cn('size-4 transition-transform', showItems && 'rotate-180')} />
                {showItems ? 'Hide entries' : `Check the ${data.items.length} entries`}{excluded.size > 0 && ` (${excluded.size} left out)`}
              </button>
              {showItems && (
                <ul className="ledger mt-3 max-h-96 overflow-y-auto rounded-xl border border-rule">
                  {data.items.map((i) => (
                    <li key={i.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                        <input type="checkbox" className="size-4 accent-[var(--ink)]" checked={!excluded.has(i.id)} onChange={(e) => {
                          const n = new Set(excluded)
                          if (e.target.checked) n.delete(i.id)
                          else n.add(i.id)
                          setExcluded(n)
                        }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{txnTitle(i)}</span>
                          <span className="block text-xs text-slate">{day(i.txn_date)}{i.project_name ? ` · ${i.project_name}` : ''}</span>
                        </span>
                        <span className={cn('num text-sm font-medium', i.signed > 0 ? 'text-rupee' : 'text-khata')}>{money(i.signed, { sign: true })}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            {net > 0 && (
              <>
                <section className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-semibold">Keep in reserve</h2>
                    <div className="flex gap-1">
                      {[0, 10, 20, 30].map((p) => (
                        <button key={p} type="button" onClick={() => { setReserveTouched(true); setReserve(Math.round((net * p) / 100)) }}
                          className={cn('h-7 rounded-full px-2.5 text-sm', res === Math.round((net * p) / 100) ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>{p}%</button>
                      ))}
                    </div>
                  </div>
                  <AmountInput size="md" value={reserve} onChange={(v) => { setReserveTouched(true); setReserve(v) }} hint={net ? `${pct((res / net) * 100, 1)} of the profit stays in the business` : undefined} />
                </section>

                <section className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-semibold">Share between owners</h2>
                    {rows.some((r) => r.touched) && <button type="button" onClick={resetSplit} className="text-sm text-indigo">Reset to percentages</button>}
                  </div>
                  {data.project_override && <p className="flex items-center gap-1.5 text-sm text-slate"><Info className="size-4" /> This project has its own owner percentages.</p>}
                  <Panel className="ledger overflow-hidden">
                    {rows.map((r, i) => {
                      const o = data.owners.find((x) => x.owner_id === r.owner_id)!
                      return (
                        <div key={r.owner_id} className="flex flex-col gap-3 p-4">
                          <div className="flex items-center gap-3">
                            <Avatar name={o.name} color={o.color} size={36} />
                            <span className="flex-1 font-medium">{o.name}</span>
                            <label className="flex items-center gap-1 text-sm text-slate">
                              <input type="number" min={0} max={100} step="0.01" value={r.pct} onChange={(e) => setPct(i, Number(e.target.value))}
                                className="num h-9 w-20 rounded-lg border border-rule-strong bg-sheet px-2 text-right text-base text-ink" aria-label={`${o.name} percentage`} />%
                            </label>
                          </div>
                          <AmountInput size="md" value={r.share} onChange={(v) => setShare(i, v ?? 0)} />
                          {o.advance > 0 && (
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="text-slate">{o.name} took {money(o.advance)} in advance. Take back</span>
                              <input inputMode="decimal" value={r.deduct / 100} onChange={(e) => {
                                const v = Math.round(Number(e.target.value.replace(/,/g, '')) * 100) || 0
                                setRows((rs) => rs.map((x, j) => (j === i ? { ...x, deduct: Math.max(0, Math.min(v, o.advance, x.share)) } : x)))
                              }} className="num h-8 w-28 rounded-md border border-rule-strong bg-sheet px-2 text-right" aria-label="Advance to deduct" />
                              <span className="text-slate">from this share</span>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </Panel>
                  {Math.abs(pctTotal - 100) > 0.001 && <p className="text-sm text-saffron">Percentages add up to {pct(pctTotal, 2)}, not 100%.</p>}
                </section>

                <Panel className="p-5">
                  <h2 className="mb-3 font-semibold">Summary</h2>
                  <div className="flex flex-col gap-1.5">
                    {rows.map((r) => {
                      const o = data.owners.find((x) => x.owner_id === r.owner_id)!
                      return <Line key={r.owner_id} label={`${o.name}${r.deduct ? ` (after taking back ${money(r.deduct)})` : ''}`} value={r.share - r.deduct} plain />
                    })}
                    <Line label="Reserve" value={res} plain />
                    {left !== 0 && (
                      <div className="mt-1 rounded-lg bg-saffron-soft px-3 py-2 text-sm text-saffron">
                        <div className="flex justify-between">
                          <span>{left > 0 ? 'Not given to anyone' : 'Over the profit by'}</span>
                          <span className="num font-medium">{money(Math.abs(left))}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {rows.map((r, i) => r.share + left >= 0 && (
                            <button key={r.owner_id} type="button" onClick={() => setShare(i, r.share + left)}
                              className="rounded-full bg-sheet px-2.5 py-1 text-xs font-medium text-ink hover:bg-sunk">
                              {left > 0 ? 'Give it to' : 'Take it from'} {data.owners.find((x) => x.owner_id === r.owner_id)?.name}
                            </button>
                          ))}
                          {left > 0 && <button type="button" onClick={() => { setReserveTouched(true); setReserve(res + left) }} className="rounded-full bg-sheet px-2.5 py-1 text-xs font-medium text-ink hover:bg-sunk">Put it in reserve</button>}
                        </div>
                      </div>
                    )}
                  </div>
                  <p className="mt-4 text-sm text-slate">
                    Shares become money owed to each owner. Pay them out whenever you're ready, in full or in parts.
                    {needsApproval && ' Every owner will be asked to approve before this takes effect.'}
                  </p>
                </Panel>

                <div className="flex flex-col gap-3">
                  <Input label="Name (optional)" placeholder={`e.g. ${new Date().toLocaleString('en', { month: 'long' })} profit`} value={title} onChange={(e) => setTitle(e.target.value)} />
                  <Textarea label="Note (optional)" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>

                {error && <p className="rounded-lg bg-khata-soft px-3 py-2 text-sm text-khata">{error}</p>}
                <Button variant="primary" size="lg" block loading={busy} onClick={submit}>
                  {needsApproval ? 'Send for approval' : `Confirm split of ${money(net)}`}
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </Page>
  )
}

function Line({ label, value, plain }: { label: string; value: number; plain?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-slate">{label}</span>
      <span className={cn('num font-medium', !plain && value > 0 && 'text-rupee', !plain && value < 0 && 'text-khata')}>{plain ? money(value) : money(value, { sign: true })}</span>
    </div>
  )
}
