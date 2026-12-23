import { Link, NavLink, Navigate, useParams } from 'react-router'
import { Building2, ChevronRight, Database, Scale, Tags, UserRound, Users, Wallet, type LucideIcon } from 'lucide-react'
import { useCompany } from '@/lib/session'
import { useDesktop } from '@/lib/hooks'
import { Page, PageHeader } from '@/components/ui/page'
import { Panel } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import Me from './Me'
import CompanySettings from './CompanySettings'
import People from './People'
import Owners from './Owners'
import Accounts from './Accounts'
import Categories from './Categories'
import DataSettings from './DataSettings'

type Key = 'me' | 'company' | 'people' | 'owners' | 'accounts' | 'categories' | 'data'
const sections: { key: Key; label: string; sub: string; icon: LucideIcon; perm: string | null; page: () => React.ReactNode }[] = [
  { key: 'me', label: 'My profile', sub: 'Your name, colour, theme and this device', icon: UserRound, perm: null, page: () => <Me /> },
  { key: 'company', label: 'Company', sub: 'Name, numbers, financial year, profit rules', icon: Building2, perm: 'settings.manage', page: () => <CompanySettings /> },
  { key: 'people', label: 'People and roles', sub: 'Who can use the app and what they can see', icon: Users, perm: 'people.manage', page: () => <People /> },
  { key: 'owners', label: 'Owners and shares', sub: 'Who owns the company and how profit is split', icon: Scale, perm: 'people.manage', page: () => <Owners /> },
  { key: 'accounts', label: 'Money accounts', sub: 'Cash, bank and wallets', icon: Wallet, perm: 'settings.manage', page: () => <Accounts /> },
  { key: 'categories', label: 'Categories', sub: 'For sales, expenses and ideas', icon: Tags, perm: 'settings.manage', page: () => <Categories /> },
  { key: 'data', label: 'Data and history', sub: 'Export, trash and every change made', icon: Database, perm: null, page: () => <DataSettings /> },
]

export default function Settings() {
  const { section } = useParams()
  const { can } = useCompany()
  const desktop = useDesktop()
  const allowed = sections.filter((s) => !s.perm || can(s.perm))
  const current = allowed.find((s) => s.key === section)

  if (section && !current) return <Navigate to="/settings" replace />
  // On a phone, /settings is the list and each section is its own page
  if (!desktop && !current) {
    return (
      <Page width="narrow">
        <PageHeader title="Settings" />
        <Panel className="ledger overflow-hidden">
          {allowed.map((s) => (
            <Link key={s.key} to={`/settings/${s.key}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-sunk/60">
              <s.icon className="size-5 shrink-0 text-slate" />
              <span className="min-w-0 flex-1"><span className="block font-medium">{s.label}</span><span className="block text-sm text-slate">{s.sub}</span></span>
              <ChevronRight className="size-4 text-faint" />
            </Link>
          ))}
        </Panel>
      </Page>
    )
  }
  const shown = current ?? allowed[0]
  return (
    <Page width="wide">
      <PageHeader title={desktop ? 'Settings' : shown.label} back={desktop ? undefined : '/settings'} />
      <div className="grid gap-8 md:grid-cols-[220px_1fr]">
        {desktop && (
          <nav aria-label="Settings sections" className="flex flex-col gap-0.5 self-start md:sticky md:top-6">
            {allowed.map((s) => (
              <NavLink key={s.key} to={`/settings/${s.key}`}
                className={() => cn('flex items-center gap-3 rounded-lg px-3 py-2 text-[15px]', s.key === shown.key ? 'bg-sunk font-medium text-ink' : 'text-slate hover:bg-sunk/60 hover:text-ink')}>
                <s.icon className="size-4 shrink-0" />{s.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="min-w-0 max-w-3xl">{shown.page()}</div>
      </div>
    </Page>
  )
}
