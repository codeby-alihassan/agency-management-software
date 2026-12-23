import { useMemo, useState } from 'react'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { Panel, Section, Switch } from '@/components/ui/bits'

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const zones = ['Asia/Karachi', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Kolkata', 'Asia/Dhaka', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney', 'UTC']

export default function CompanySettings() {
  const { company, can } = useCompany()
  const [f, setF] = useState({
    name: company.name, legal_name: company.legal_name ?? '', phone: company.phone ?? '', email: company.email ?? '',
    website: company.website ?? '', address: company.address ?? '', reg_no: company.reg_no ?? '',
    number_format: company.number_format, fiscal_year_start: company.fiscal_year_start, timezone: company.timezone,
    default_reserve_pct: Number(company.default_reserve_pct), require_distribution_approval: company.require_distribution_approval,
  })
  const [saved, setSaved] = useState(f)
  const dirty = useMemo(() => JSON.stringify(f) !== JSON.stringify(saved), [f, saved])
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const save = useAction('update_company', { success: 'Company settings saved', onSuccess: () => setSaved(f) })
  const sample = (12500000).toLocaleString(f.number_format === 'lakh' ? 'en-IN' : 'en-US')
  const admin = can('people.manage')

  function submit() {
    const p: Record<string, unknown> = { ...f }
    for (const k of ['legal_name', 'phone', 'email', 'website', 'address', 'reg_no']) p[k] = (p[k] as string).trim() || null
    if (!admin) delete p.require_distribution_approval
    save.mutate(p)
  }

  return (
    <div className="flex flex-col gap-8">
      <Section title="Details">
        <Panel className="flex flex-col gap-4 p-5">
          <Input label="Name" value={f.name} onChange={(e) => set('name', e.target.value)} />
          <Input label="Registered name" value={f.legal_name} onChange={(e) => set('legal_name', e.target.value)} placeholder="As on official papers" />
          <Input label="Phone" value={f.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" />
          <Input label="Email" type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />
          <Input label="Website" value={f.website} onChange={(e) => set('website', e.target.value)} />
          <Input label="NTN or registration number" value={f.reg_no} onChange={(e) => set('reg_no', e.target.value)} />
          <Textarea label="Address" value={f.address} onChange={(e) => set('address', e.target.value)} rows={2} />
        </Panel>
      </Section>

      <Section title="Numbers and dates">
        <Panel className="flex flex-col gap-4 p-5">
          <Field label="Main currency" hint="Set when the company was created. All amounts are kept in it.">
            <p className="flex h-11 items-center font-medium">{company.base_currency === 'PKR' ? 'Pakistani rupee (PKR)' : company.base_currency}</p>
          </Field>
          <Select label="Number style" value={f.number_format} onChange={(e) => set('number_format', e.target.value as 'intl' | 'lakh')} hint={`Looks like ${company.base_currency === 'PKR' ? 'Rs ' : ''}${sample}`}>
            <option value="intl">1,000,000 (million)</option>
            <option value="lakh">10,00,000 (lakh)</option>
          </Select>
          <Select label="Financial year starts in" value={f.fiscal_year_start} onChange={(e) => set('fiscal_year_start', Number(e.target.value))} hint="Used for “this year” in reports and goals.">
            {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
          <Select label="Time zone" value={f.timezone} onChange={(e) => set('timezone', e.target.value)} hint="Decides when “today” starts for tasks and entries.">
            {[...new Set([f.timezone, ...zones])].map((z) => <option key={z} value={z}>{z.replace('_', ' ')}</option>)}
          </Select>
        </Panel>
      </Section>

      <Section title="Profit rules" sub="Nothing is split by itself. These are only the starting suggestions when you split profit.">
        <Panel className="flex flex-col gap-5 p-5">
          <Input label="Suggested reserve (%)" type="number" min={0} max={100} step="0.5" value={f.default_reserve_pct}
            onChange={(e) => set('default_reserve_pct', Number(e.target.value))} hint="Share of profit kept in the business. You can change it on every split." />
          <div data-help="settings.company.approval">
            <Switch checked={f.require_distribution_approval} onChange={(v) => set('require_distribution_approval', v)} disabled={!admin}
              label="Every owner approves a profit split" hint={admin ? 'A split only takes effect after all owners approve it.' : 'Only an admin can change this.'} />
          </div>
        </Panel>
      </Section>

      {/* stays at the bottom of the screen while you scroll, so saving is always one tap away */}
      <div className="sticky bottom-0 -mx-4 flex flex-col gap-1.5 border-t border-rule bg-paper/92 px-4 pt-3 backdrop-blur-md md:mx-0 md:px-0"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
        {dirty && <span className="text-sm text-slate">You have changes that aren’t saved</span>}
        <Button variant="primary" size="lg" className="self-start" loading={save.isPending} disabled={!f.name.trim() || !dirty} onClick={submit} data-help="settings.company.save">
          Save company settings
        </Button>
      </div>
    </div>
  )
}
