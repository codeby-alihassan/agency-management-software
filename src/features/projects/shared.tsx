import type { ProjectDeal, ProjectStatus } from '@/lib/types'
import type { Tone } from '@/components/ui/bits'
import { SubNav } from '@/app/AppShell'

export const projectStatus: Record<ProjectStatus, { label: string; tone: Tone; group: 'pipeline' | 'work' | 'done' }> = {
  lead: { label: 'Lead', tone: 'neutral', group: 'pipeline' },
  proposal: { label: 'Proposal sent', tone: 'info', group: 'pipeline' },
  negotiation: { label: 'Negotiating', tone: 'warn', group: 'pipeline' },
  planned: { label: 'Planned', tone: 'neutral', group: 'work' },
  active: { label: 'In progress', tone: 'info', group: 'work' },
  on_hold: { label: 'On hold', tone: 'warn', group: 'work' },
  delivered: { label: 'Delivered', tone: 'in', group: 'done' },
  maintenance: { label: 'Maintenance', tone: 'in', group: 'done' },
  closed: { label: 'Closed', tone: 'neutral', group: 'done' },
  lost: { label: 'Lost', tone: 'out', group: 'done' },
}
export const statusOrder = Object.keys(projectStatus) as ProjectStatus[]

export const projectCategories = ['Website', 'Online store', 'Mobile app', 'Web app', 'POS system', 'Desktop app', 'Design', 'Marketing', 'Consulting', 'Other']

export const projectDeals: Record<ProjectDeal, string> = {
  custom: 'Custom build for a client',
  product: 'One of our products',
  saas: 'Subscription (SaaS)',
  maintenance: 'Maintenance / support',
  internal: 'Internal, for ourselves',
}

export function ProjectsNav() {
  return (
    <SubNav links={[
      { to: '/projects', label: 'Projects', end: true },
      { to: '/projects/clients', label: 'Clients' },
      { to: '/projects/products', label: 'Products' },
    ]} />
  )
}
