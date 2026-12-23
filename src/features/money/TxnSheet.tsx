import { useMemo, useRef, useState } from 'react'
import { ChevronDown, Paperclip, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { call, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { cn } from '@/lib/cn'
import { today } from '@/lib/dates'
import { baseCurrency, currencies, money } from '@/lib/money'
import { uploadFile } from '@/lib/files'
import type { Category, Client, Loan, MoneyOverview, Product, Project, Txn, TxnKind } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button, IconButton } from '@/components/ui/button'
import { ChoiceList } from '@/components/ui/bits'
import { Dot } from '@/components/ui/row'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'
import { kindGroups, kinds } from './shared'

type Form = {
  kind: TxnKind | null
  amount: number | null
  currency: string
  fx_rate: string
  txn_date: string
  account_id: string
  to_account_id: string
  category_id: string
  project_id: string
  milestone_id: string
  client_id: string
  product_id: string
  owner_id: string
  loan_id: string
  new_party: string
  title: string
  notes: string
  reference: string
  distribution_ref: string
}

const fromTxn = (t: Partial<Txn>, kind?: TxnKind): Form => ({
  kind: (t.kind ?? kind ?? null) as TxnKind | null,
  amount: t.amount ?? null,
  currency: t.currency ?? baseCurrency(),
  fx_rate: t.fx_rate && Number(t.fx_rate) !== 1 ? String(t.fx_rate) : '',
  txn_date: t.txn_date ?? today(),
  account_id: t.account_id ?? '',
  to_account_id: t.to_account_id ?? '',
  category_id: t.category_id ?? '',
  project_id: t.project_id ?? '',
  milestone_id: t.milestone_id ?? '',
  client_id: t.client_id ?? '',
  product_id: t.product_id ?? '',
  owner_id: t.owner_id ?? '',
  loan_id: t.loan_id ?? '',
  new_party: '',
  title: t.title ?? '',
  notes: t.notes ?? '',
  reference: t.reference ?? '',
  distribution_ref: t.distribution_ref ?? '',
})

export default function TxnSheet({ open, onClose, kind, preset, edit }: { open: boolean; onClose: () => void; kind?: TxnKind; preset?: Partial<Txn>; edit?: Txn }) {
  const { accounts, categories, owners, can, backend, company } = useCompany()
  const qc = useQueryClient()
  const [f, setF] = useState<Form>(() => {
    const init = fromTxn(edit ?? preset ?? {}, kind)
    if (!init.account_id && !edit) {
      const live = accounts.filter((a) => !a.is_archived)
      const last = localStorage.getItem('cos.lastAccount')
      init.account_id = live.find((a) => a.id === last)?.id ?? (live.length === 1 ? live[0].id : '')
    }
    // money from a client project is almost always a project payment
    if (!edit && !init.category_id && init.kind === 'income' && init.project_id) {
      init.category_id = categories.find((c) => c.kind === 'income' && !c.is_archived && /project/i.test(c.name))?.id ?? ''
    }
    return init
  })
  const [more, setMore] = useState(!!(edit && (edit.notes || edit.reference || Number(edit.fx_rate) !== 1)))
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newCat, setNewCat] = useState<string | null>(null)
  // the category list starts open until something is picked, then folds to one line
  const [catOpen, setCatOpen] = useState<boolean | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }))

  const k = f.kind
  const meta = k ? kinds[k] : null
  const isPL = k === 'income' || k === 'expense'
  const isLoan = k === 'loan_in' || k === 'loan_repay' || k === 'credit_out' || k === 'credit_back'
  const isOwner = k === 'owner_invest' || k === 'owner_advance' || k === 'capital_return' || k === 'payout'
  const noAccount = k === 'reserve_add' || k === 'reserve_release'
  const loanDir = k === 'loan_in' || k === 'loan_repay' ? 'borrowed' : 'lent'
  const canNewLoan = k === 'loan_in' || k === 'credit_out'

  const activeAccounts = accounts.filter((a) => !a.is_archived || a.id === f.account_id || a.id === f.to_account_id)
  const cats = categories.filter((c: Category) => c.kind === k && (!c.is_archived || c.id === f.category_id))
  const cat = cats.find((c) => c.id === f.category_id)
  const showCats = catOpen ?? !f.category_id

  const projects = useApi<Project[]>('list_projects', open && isPL && can('projects.view') ? {} : null)
  const project = useApi<Project>('get_project', open && k === 'income' && f.project_id ? { id: f.project_id } : null)
  const clients = useApi<Client[]>('list_clients', open && k === 'income' && can('projects.view') ? {} : null)
  const products = useApi<Product[]>('list_products', open && k === 'income' && can('projects.view') ? {} : null)
  const loans = useApi<Loan[]>('list_loans', open && isLoan ? { direction: loanDir } : null)
  const overview = useApi<MoneyOverview>('money_overview', open && (isOwner || k === 'reserve_release' || k === 'reserve_add') ? {} : null)

  const owner = overview.data?.owners.find((o) => o.id === f.owner_id)
  const loan = loans.data?.find((l) => l.id === f.loan_id)
  const foreign = f.currency !== baseCurrency()
  const baseAmount = f.amount != null && foreign && Number(f.fx_rate) > 0 ? Math.round(f.amount * Number(f.fx_rate)) : f.amount

  const accountLabel = meta?.dir === 'in' ? 'Received into' : k === 'transfer' ? 'From' : 'Paid from'
  const projectOptions = useMemo(() => (projects.data ?? []).filter((p) => !['lost', 'closed'].includes(p.status) || p.id === f.project_id), [projects.data, f.project_id])

  async function save() {
    setError(null)
    if (!k) return setError('Choose what kind of entry this is')
    if (!f.amount || f.amount <= 0) return setError('Enter the amount')
    if (!noAccount && !f.account_id) return setError(`Choose the account (${accountLabel.toLowerCase()})`)
    if (isLoan && !f.loan_id && !(canNewLoan && f.new_party.trim())) return setError(canNewLoan ? 'Choose who this is with, or type a new name' : 'Choose the loan')
    if (isOwner && !f.owner_id) return setError('Choose the owner')
    setBusy(true)
    try {
      let loanId = f.loan_id
      if (isLoan && !loanId && f.new_party.trim()) {
        const l = await call<Loan>('save_loan', { direction: loanDir, party_name: f.new_party.trim(), start_date: f.txn_date })
        loanId = l.id
      }
      const payload: Record<string, unknown> = {
        kind: k, amount: f.amount, currency: f.currency, fx_rate: foreign ? Number(f.fx_rate) || null : 1,
        txn_date: f.txn_date, account_id: f.account_id || null, to_account_id: f.to_account_id || null,
        category_id: f.category_id || null, project_id: f.project_id || null, milestone_id: f.milestone_id || null,
        client_id: f.client_id || null, product_id: f.product_id || null, owner_id: f.owner_id || null,
        loan_id: loanId || null, title: f.title.trim() || null, notes: f.notes.trim() || null,
        reference: f.reference.trim() || null, distribution_ref: f.distribution_ref || null,
      }
      if (edit) Object.assign(payload, { id: edit.id, version: edit.version })
      const t = await call<Txn>('save_transaction', payload)
      if (f.account_id) localStorage.setItem('cos.lastAccount', f.account_id)
      for (const file of files) await uploadFile(backend, company.id, 'transactions', t.id, file, { name: file.name })
      await qc.invalidateQueries()
      toast.success(edit ? 'Changes saved' : `${kinds[k].short} saved: ${money(t.base_amount)}`)
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function addCategory() {
    if (!newCat?.trim() || !k) return
    try {
      const c = await call<Category>('save_category', { kind: k, name: newCat.trim() })
      await qc.invalidateQueries({ queryKey: ['session'] })
      set({ category_id: c.id })
      setNewCat(null)
      setCatOpen(false)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => !v && onClose()}
      title={edit ? `Edit ${meta?.short.toLowerCase() ?? 'entry'}` : meta ? meta.label : 'New money entry'}
      description={meta && !edit ? meta.help : undefined}
      footer={k ? (
        <div className="flex gap-2">
          {!edit && !kind && <Button variant="ghost" size="lg" data-help="money.txn.changeType" onClick={() => set({ kind: null })}>Change type</Button>}
          <Button variant="primary" size="lg" className="flex-1" loading={busy} onClick={save}>{edit ? 'Save changes' : 'Save'}</Button>
        </div>
      ) : undefined}
    >
      {!k ? (
        <div className="flex flex-col gap-5">
          {kindGroups.map((g) => (
            <div key={g.title}>
              <h3 className="mb-2 text-sm font-medium text-slate">{g.title}</h3>
              <div className="ledger overflow-hidden rounded-2xl bg-sheet">
                {g.kinds.map((kk) => {
                  const m = kinds[kk]
                  if (kk === 'payout' && !can('finance.distribute')) return null
                  return (
                    <button key={kk} type="button" data-help={`money.kind.${kk}`} onClick={() => { set({ kind: kk, category_id: '' }); setCatOpen(null); setNewCat(null) }}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-sunk/60">
                      <m.icon className={cn('mt-0.5 size-[18px] shrink-0', m.dir === 'in' ? 'text-rupee' : m.dir === 'out' ? 'text-khata' : 'text-slate')} />
                      <span>
                        <span className="block font-medium">{m.label}</span>
                        <span className="block text-sm text-slate">{m.help}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <AmountInput value={f.amount} onChange={(v) => set({ amount: v })} currency={f.currency} autoFocus={!edit} tone={meta?.dir === 'in' ? 'in' : meta?.dir === 'out' ? 'out' : 'neutral'}
            hint={foreign && baseAmount ? `= ${money(baseAmount)}` : undefined} />

          {k === 'payout' && owner && (
            <button type="button" onClick={() => set({ amount: owner.payable })} className="-mt-2 self-start text-sm text-indigo">
              {owner.name} is owed {money(owner.payable)}. Pay all of it
            </button>
          )}
          {k === 'reserve_release' && overview.data && <p className="-mt-2 text-sm text-slate">Reserve has {money(overview.data.position.reserve)}</p>}
          {k === 'reserve_add' && overview.data && <p className="-mt-2 text-sm text-slate">Undistributed profit: {money(overview.data.position.undistributed)}</p>}
          {(k === 'loan_repay' || k === 'credit_back') && loan && (
            <button type="button" onClick={() => set({ amount: loan.outstanding })} className="-mt-2 self-start text-sm text-indigo">
              {money(loan.outstanding)} still {k === 'loan_repay' ? 'owed' : 'to come back'}. Use full amount
            </button>
          )}

          {isPL && (
            <Field label={<span data-help="money.category">Category</span>}>
              {!showCats ? (
                <button type="button" aria-expanded={false} onClick={() => setCatOpen(true)}
                  className="flex h-11 w-full items-center gap-2.5 rounded-lg border border-rule-strong bg-sheet px-3 text-left transition-colors hover:bg-sunk/60">
                  {cat && <Dot color={cat.color} className="size-2.5" />}
                  <span className={cn('min-w-0 flex-1 truncate', !cat && 'text-faint')}>{cat?.name ?? 'No category'}</span>
                  <span className="text-sm text-slate">Change</span>
                  <ChevronDown className="size-4 shrink-0 text-faint" aria-hidden />
                </button>
              ) : (
                <div className="ledger overflow-hidden rounded-2xl bg-sheet">
                  <ChoiceList
                    label="Category"
                    className="rounded-none bg-transparent"
                    value={f.category_id}
                    onChange={(v) => { set({ category_id: v }); setCatOpen(false) }}
                    options={[
                      { value: '', label: 'No category' },
                      ...cats.map((c) => ({ value: c.id, label: c.name, icon: <Dot color={c.color} className="size-2.5" /> })),
                    ]}
                  />
                  {can('settings.manage') && (newCat === null ? (
                    <button type="button" data-help="money.category.new" onClick={() => setNewCat('')}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left text-slate transition-colors hover:bg-sunk/60 hover:text-ink">
                      <Plus className="size-[18px] shrink-0" /> New category
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 py-2 pr-2 pl-3">
                      <input autoFocus value={newCat} onChange={(e) => setNewCat(e.target.value)} aria-label="New category name"
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategory() } if (e.key === 'Escape') setNewCat(null) }}
                        placeholder="Category name"
                        className="h-10 min-w-0 flex-1 rounded-lg border border-rule-strong bg-sheet px-3 text-base outline-none focus:border-indigo" />
                      <Button size="sm" variant="primary" disabled={!newCat.trim()} onClick={addCategory}>Add</Button>
                      <IconButton size="sm" label="Cancel" onClick={() => setNewCat(null)}><X className="size-4" /></IconButton>
                    </div>
                  ))}
                </div>
              )}
            </Field>
          )}

          <Input label={k === 'income' ? 'What was it for?' : k === 'expense' ? 'What did you pay for?' : 'Description'} value={f.title} onChange={(e) => set({ title: e.target.value })}
            placeholder={k === 'income' ? 'e.g. POS system advance' : k === 'expense' ? 'e.g. December salaries' : 'Optional'} />

          <Input label="Date" type="date" value={f.txn_date} onChange={(e) => set({ txn_date: e.target.value })} max="2999-12-31" />
          {!noAccount && (
            <Select label={accountLabel} value={f.account_id} onChange={(e) => set({ account_id: e.target.value })} placeholder="Choose">
              {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          )}

          {k === 'transfer' && (
            <Select label="To" value={f.to_account_id} onChange={(e) => set({ to_account_id: e.target.value })} placeholder="Choose">
              {activeAccounts.filter((a) => a.id !== f.account_id).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          )}

          {isOwner && (
            <Select label="Owner" value={f.owner_id} onChange={(e) => set({ owner_id: e.target.value })} placeholder="Choose"
              hint={owner ? `Owed ${money(owner.payable)} · advances ${money(owner.advance)} · invested ${money(owner.capital)}` : undefined}>
              {owners.filter((o) => o.status === 'active' || o.id === f.owner_id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          )}

          {isLoan && (
            <Field label={loanDir === 'borrowed' ? 'Borrowed from' : 'Lent to'}>
              <Select value={f.loan_id} onChange={(e) => set({ loan_id: e.target.value, new_party: '' })} placeholder={canNewLoan ? 'Someone new' : 'Choose'}>
                {(loans.data ?? []).filter((l) => l.status === 'open' || l.id === f.loan_id).map((l) => (
                  <option key={l.id} value={l.id}>{l.party_name}{l.outstanding ? ` (${money(l.outstanding)} open)` : ''}</option>
                ))}
              </Select>
              {canNewLoan && !f.loan_id && (
                <Input placeholder={loanDir === 'borrowed' ? 'Who lent the money?' : 'Who are you lending to?'} value={f.new_party} onChange={(e) => set({ new_party: e.target.value })} />
              )}
            </Field>
          )}

          {isPL && can('projects.view') && (
            <Select label="Project" value={f.project_id} onChange={(e) => set({ project_id: e.target.value, milestone_id: '' })} placeholder="No project">
              {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.name}{p.client_name ? ` · ${p.client_name}` : ''}</option>)}
            </Select>
          )}
          {k === 'income' && f.project_id && !!project.data?.milestones?.length && (
            <Select label="Payment milestone" value={f.milestone_id} onChange={(e) => set({ milestone_id: e.target.value })} placeholder="Not tied to a milestone">
              {project.data.milestones.map((m) => <option key={m.id} value={m.id}>{m.title}{m.amount ? ` · ${money(m.amount)}` : ''}</option>)}
            </Select>
          )}
          {k === 'income' && !f.project_id && can('projects.view') && (
            <Select label="Client" value={f.client_id} onChange={(e) => set({ client_id: e.target.value })} placeholder="No client">
              {(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}
          {k === 'income' && !!products.data?.length && (
            <Select label="Product" value={f.product_id} onChange={(e) => set({ product_id: e.target.value })} placeholder="No product">
              {products.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}

          <button type="button" data-help="money.txn.more" aria-expanded={more} onClick={() => setMore(!more)} className="flex items-center gap-1 self-start text-sm font-medium text-slate hover:text-ink">
            <ChevronDown className={cn('size-4 transition-transform', more && 'rotate-180')} /> Note, reference, currency, receipt
          </button>
          {more && (
            <div className="flex flex-col gap-4">
              <Textarea label="Note" value={f.notes} onChange={(e) => set({ notes: e.target.value })} rows={2} />
              <Input label="Reference" placeholder="Invoice or receipt number" value={f.reference} onChange={(e) => set({ reference: e.target.value })} />
              <Select label="Currency" value={f.currency} onChange={(e) => set({ currency: e.target.value })}>
                {currencies.map((c) => <option key={c}>{c}</option>)}
              </Select>
              {foreign && (
                <Input label={`1 ${f.currency} = ? ${baseCurrency()}`} inputMode="decimal" value={f.fx_rate} onChange={(e) => set({ fx_rate: e.target.value.replace(/[^\d.]/g, '') })} placeholder="e.g. 280.50" />
              )}
              <div>
                <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => setFiles([...files, ...Array.from(e.target.files ?? [])])} />
                <Button variant="secondary" size="sm" icon={<Paperclip className="size-4" />} data-help="money.txn.attach" onClick={() => fileRef.current?.click()}>Attach receipt</Button>
                {files.map((file, i) => (
                  <div key={i} className="mt-2 flex items-center gap-2 text-sm">
                    <Paperclip className="size-3.5 text-faint" />
                    <span className="truncate">{file.name}</span>
                    <button type="button" aria-label="Remove" onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="size-3.5 text-faint" /></button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {error && <p className="rounded-lg bg-khata-soft px-3 py-2 text-sm text-khata">{error}</p>}
        </div>
      )}
    </Sheet>
  )
}
