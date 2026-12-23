import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'
import { useCompany } from '@/lib/session'
import { Page, PageHeader } from '@/components/ui/page'
import { sectionByKey } from '@/app/nav'
import Me from './Me'
import NotificationSettings from './NotificationSettings'
import CompanySettings from './CompanySettings'
import People from './People'
import Owners from './Owners'
import Accounts from './Accounts'
import Categories from './Categories'
import DataSettings from './DataSettings'

/**
 * One settings page per address (/settings/me, /settings/people …). The menu lists them, so
 * there is no list of sections here. `perm` is who may open the page; `label` is only used if
 * the menu has no item for it (the title normally comes from the menu, so the two always match).
 * A one-line `sub` is only given to pages that are a single list.
 */
const pages: { key: string; label: string; perm: string | null; sub?: string; render: () => ReactNode }[] = [
  { key: 'me', label: 'My profile', perm: null, render: () => <Me /> },
  { key: 'notifications', label: 'Notifications', perm: null, render: () => <NotificationSettings /> },
  { key: 'company', label: 'Company', perm: 'settings.manage', render: () => <CompanySettings /> },
  { key: 'people', label: 'People and roles', perm: 'people.manage', render: () => <People /> },
  { key: 'owners', label: 'Owners and shares', perm: 'people.manage', render: () => <Owners /> },
  {
    key: 'accounts', label: 'Money accounts', perm: 'settings.manage',
    sub: 'Every place the company keeps money. Each entry says which account it came from or went to.',
    render: () => <Accounts />,
  },
  {
    key: 'categories', label: 'Categories', perm: 'settings.manage',
    sub: 'Group entries and ideas, so reports can tell you where money comes from and where it goes.',
    render: () => <Categories />,
  },
  { key: 'data', label: 'Data and history', perm: null, render: () => <DataSettings /> },
]

const menu = sectionByKey('settings').groups.flatMap((g) => g.items)

export default function Settings() {
  const { section } = useParams()
  const { can } = useCompany()
  const page = pages.find((p) => p.key === section)
  if (!page || (page.perm && !can(page.perm))) return <Navigate to="/settings/me" replace />
  const title = menu.find((i) => i.key === page.key)?.label ?? page.label
  return (
    <Page width="narrow">
      <PageHeader title={title} sub={page.sub} />
      {page.render()}
    </Page>
  )
}
