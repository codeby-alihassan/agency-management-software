import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import type { Backend } from '@/lib/backend'
import { Logo } from '@/app/Splash'
import { Button, IconButton } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { AmountInput } from '@/components/ui/amount-input'
import { Switch } from '@/components/ui/bits'
import { currencies, money, setMoneyDefaults } from '@/lib/money'
import { today } from '@/lib/dates'

interface OwnerDraft { name: string; email: string; ownership_pct: string; profit_pct: string; is_me: boolean }
interface AccountDraft { name: string; type: string; opening: number | null }

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const steps = ['Company', 'You', 'Owners and shares', 'Where money is kept', 'Profit rules']

export default function Setup({ backend }: { backend: Backend }) {
  const qc = useQueryClient()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [company, setCompany] = useState({ name: '', base_currency: 'PKR', number_format: 'intl' as 'intl' | 'lakh', fiscal_year_start: 7, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Karachi' })
  const [me, setMe] = useState({ full_name: '', title: 'Co-founder', phone: '' })
  const [owners, setOwners] = useState<OwnerDraft[]>([
    { name: '', email: '', ownership_pct: '50', profit_pct: '50', is_me: true },
    { name: '', email: '', ownership_pct: '50', profit_pct: '50', is_me: false },
  ])
  const [accounts, setAccounts] = useState<AccountDraft[]>([
    { name: 'Cash', type: 'cash', opening: null },
    { name: 'Bank account', type: 'bank', opening: null },
  ])
  const [openingDate, setOpeningDate] = useState(today())
  const [rules, setRules] = useState({ default_reserve_pct: '10', require_distribution_approval: true })

  setMoneyDefaults(company.base_currency, company.number_format)
  const sumOwn = owners.reduce((a, o) => a + (Number(o.ownership_pct) || 0), 0)
  const sumProfit = owners.reduce((a, o) => a + (Number(o.profit_pct) || 0), 0)
  const myName = me.full_name.trim()

  function check(): string | null {
    if (step === 0 && !company.name.trim()) return 'Enter your company name'
    if (step === 1 && !myName) return 'Enter your name'
    if (step === 2) {
      if (owners.some((o) => !o.is_me && !o.name.trim())) return 'Give every owner a name, or remove the empty row'
      if (Math.abs(sumOwn - 100) > 0.001) return `Ownership adds up to ${sumOwn}%. It must be 100%.`
      if (Math.abs(sumProfit - 100) > 0.001) return `Profit shares add up to ${sumProfit}%. They must be 100%.`
      if (owners.some((o) => o.email && !/^\S+@\S+\.\S+$/.test(o.email))) return 'One of the emails looks wrong'
    }
    if (step === 3 && !accounts.some((a) => a.name.trim())) return 'Add at least one place where money is kept'
    return null
  }

  function next() {
    const e = check()
    setError(e)
    if (e) return
    if (step < steps.length - 1) {
      setDir(1)
      setStep(step + 1)
    } else submit()
  }
  function back() {
    setError(null)
    setDir(-1)
    setStep(step - 1)
  }

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await backend.rpc('setup_company', {
        company: { ...company, default_reserve_pct: Number(rules.default_reserve_pct) || 0, require_distribution_approval: rules.require_distribution_approval },
        me,
        owners: owners.map((o) => ({ ...o, name: o.is_me ? myName : o.name.trim(), ownership_pct: Number(o.ownership_pct), profit_pct: Number(o.profit_pct) })),
        accounts: accounts.filter((a) => a.name.trim()).map((a) => ({ name: a.name, type: a.type, currency: company.base_currency, opening_balance: a.opening ?? 0 })),
        opening_date: openingDate,
      })
      await qc.invalidateQueries()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const updOwner = (i: number, patch: Partial<OwnerDraft>) => setOwners(owners.map((o, j) => (j === i ? { ...o, ...patch } : o)))
  const updAcc = (i: number, patch: Partial<AccountDraft>) => setAccounts(accounts.map((a, j) => (j === i ? { ...a, ...patch } : a)))

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5 pt-8 pb-6 md:pt-14">
      <div className="mb-8 flex items-center gap-3">
        <Logo size={30} />
        <span className="font-semibold tracking-tight">Set up Company OS</span>
      </div>

      <ol className="mb-6 flex gap-1.5" aria-label="Setup progress">
        {steps.map((s, i) => (
          <li key={s} className="flex-1">
            <div className={`h-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-ink' : 'bg-rule'}`} />
          </li>
        ))}
      </ol>
      <p className="text-sm text-slate">Step {step + 1} of {steps.length}</p>

      <div className="relative mt-1 flex-1">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-5"
          >
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{steps[step]}</h1>

            {step === 0 && (
              <>
                <Input label="Company name" autoFocus value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })} placeholder="e.g. Bright Pixel Studio" />
                <div className="grid grid-cols-2 gap-3">
                  <Select label="Main currency" value={company.base_currency} onChange={(e) => setCompany({ ...company, base_currency: e.target.value })}>
                    {currencies.map((c) => <option key={c}>{c}</option>)}
                  </Select>
                  <Select label="Number style" value={company.number_format} onChange={(e) => setCompany({ ...company, number_format: e.target.value as 'intl' | 'lakh' })}>
                    <option value="intl">1,000,000</option>
                    <option value="lakh">10,00,000</option>
                  </Select>
                </div>
                <Select label="Financial year starts in" value={company.fiscal_year_start} onChange={(e) => setCompany({ ...company, fiscal_year_start: Number(e.target.value) })} hint="In Pakistan this is usually July.">
                  {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </Select>
                <p className="text-sm text-slate">Amounts will look like <span className="num font-medium text-ink">{money(250000000)}</span>. You can change any of this later.</p>
              </>
            )}

            {step === 1 && (
              <>
                <Input label="Your name" autoFocus value={me.full_name} onChange={(e) => setMe({ ...me, full_name: e.target.value })} placeholder="Full name" />
                <Input label="Your title" value={me.title} onChange={(e) => setMe({ ...me, title: e.target.value })} />
                <Input label="Phone (optional)" inputMode="tel" value={me.phone} onChange={(e) => setMe({ ...me, phone: e.target.value })} />
                <p className="text-sm text-slate">You'll be the admin. You can give other people admin rights later.</p>
              </>
            )}

            {step === 2 && (
              <>
                <p className="text-slate">
                  Ownership is who owns the company. Profit share is how profit is split when you distribute it. They're usually the same, but they don't have to be. Partners with an email are added to Settings → People, where you give them a password to sign in.
                </p>
                <div className="ledger rounded-2xl bg-sheet">
                  {owners.map((o, i) => (
                    <div key={i} className="flex flex-col gap-3 p-4">
                      <div className="flex items-center gap-2">
                        {o.is_me ? (
                          <div className="flex-1 py-2 font-medium">{myName || 'You'} <span className="font-normal text-slate">(you)</span></div>
                        ) : (
                          <Input aria-label="Partner name" placeholder="Partner's name" value={o.name} onChange={(e) => updOwner(i, { name: e.target.value })} wrap="flex-1" className="flex-1" />
                        )}
                        {!o.is_me && owners.length > 1 && (
                          <IconButton label="Remove owner" onClick={() => setOwners(owners.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
                        )}
                      </div>
                      {!o.is_me && (
                        <Input aria-label="Partner email" type="email" inputMode="email" placeholder="Email to invite (optional)" value={o.email} onChange={(e) => updOwner(i, { email: e.target.value })} />
                      )}
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Owns">
                          <PctInput value={o.ownership_pct} onChange={(v) => updOwner(i, { ownership_pct: v })} />
                        </Field>
                        <Field label="Profit share">
                          <PctInput value={o.profit_pct} onChange={(v) => updOwner(i, { profit_pct: v })} />
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => setOwners([...owners, { name: '', email: '', ownership_pct: '0', profit_pct: '0', is_me: false }])}>Add owner</Button>
                  <span className={`num text-sm ${Math.abs(sumOwn - 100) < 0.001 && Math.abs(sumProfit - 100) < 0.001 ? 'text-rupee' : 'text-khata'}`}>
                    {sumOwn}% owned, {sumProfit}% profit
                  </span>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <p className="text-slate">Cash in hand, bank accounts, JazzCash, Easypaisa, Payoneer. Add what you have today and how much is in each. Leave a balance empty if you'd rather start from zero.</p>
                <div className="ledger rounded-2xl bg-sheet">
                  {accounts.map((a, i) => (
                    <div key={i} className="flex flex-col gap-3 p-4">
                      <div className="flex gap-2">
                        <Input aria-label="Account name" value={a.name} onChange={(e) => updAcc(i, { name: e.target.value })} placeholder="e.g. Meezan Bank" wrap="flex-1" className="flex-1" />
                        <Select aria-label="Account type" value={a.type} onChange={(e) => updAcc(i, { type: e.target.value })} className="w-32">
                          <option value="cash">Cash</option>
                          <option value="bank">Bank</option>
                          <option value="wallet">Wallet</option>
                          <option value="online">Online</option>
                          <option value="other">Other</option>
                        </Select>
                        <IconButton label="Remove account" onClick={() => setAccounts(accounts.filter((_, j) => j !== i))}><Trash2 className="size-4" /></IconButton>
                      </div>
                      <AmountInput size="md" value={a.opening} onChange={(v) => updAcc(i, { opening: v })} currency={company.base_currency} hint="Balance today" />
                    </div>
                  ))}
                </div>
                <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => setAccounts([...accounts, { name: '', type: 'wallet', opening: null }])} className="self-start">Add account</Button>
                <Input label="Balances are as of" type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} />
              </>
            )}

            {step === 4 && (
              <>
                <p className="text-slate">
                  Nothing is split automatically. When you decide to distribute profit, the app suggests a split using these defaults, and you change anything before confirming.
                </p>
                <Field label="Suggested reserve" hint="Share of profit kept in the business by default.">
                  <PctInput value={rules.default_reserve_pct} onChange={(v) => setRules({ ...rules, default_reserve_pct: v })} />
                </Field>
                <div className="rounded-2xl bg-sheet p-4">
                  <Switch
                    checked={rules.require_distribution_approval}
                    onChange={(v) => setRules({ ...rules, require_distribution_approval: v })}
                    label="Every owner approves a distribution"
                    hint="A profit split only takes effect after all owners tap approve."
                  />
                </div>
                <div className="rounded-2xl border border-rule p-4 text-sm text-slate">
                  <p className="font-medium text-ink">Example with your settings</p>
                  <p className="num mt-1">
                    Sale {money(3000000)} − expenses {money(500000)} = {money(2500000)}. Reserve {rules.default_reserve_pct || 0}% keeps {money(Math.round(2500000 * (Number(rules.default_reserve_pct) || 0) / 100))}, the rest is split by profit share.
                  </p>
                </div>
              </>
            )}

            {error && <p className="rounded-lg bg-khata-soft px-3 py-2 text-sm text-khata">{error}</p>}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="safe-bottom sticky bottom-0 mt-8 flex gap-2 bg-paper pt-3">
        {step > 0 && <Button variant="ghost" size="lg" onClick={back} disabled={busy}>Back</Button>}
        <Button variant="primary" size="lg" className="flex-1" onClick={next} loading={busy}>
          {step === steps.length - 1 ? 'Create company' : 'Continue'}
        </Button>
      </div>
    </div>
  )
}

function PctInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex h-11 items-center rounded-lg border border-rule-strong bg-sheet px-3 focus-within:border-indigo focus-within:ring-3 focus-within:ring-indigo/15">
      <input inputMode="decimal" className="num w-full bg-transparent outline-none" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} />
      <span className="text-faint">%</span>
    </div>
  )
}
