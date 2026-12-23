import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { createBrowserRouter, Navigate, useLocation, useNavigate } from 'react-router'
import { AppShell } from './AppShell'
import { RowsSkeleton } from '@/components/ui/bits'
import { useCompany } from '@/lib/session'
import { drawer } from './drawer'
import { firstItem, locate, sections, visibleSection } from './nav'
import { lastPlace } from './places'

function page(load: () => Promise<{ default: ComponentType }>) {
  const C = lazy(load)
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 pt-20 md:px-8"><RowsSkeleton rows={6} /></div>}>
      <C />
    </Suspense>
  )
}

/**
 * There is no home page. The app opens where you last were (or on Tasks), and on a phone it
 * opens with the menu showing, like Discord.
 */
function Start() {
  const { can } = useCompany()
  const nav = useNavigate()
  const loc = useLocation()
  useEffect(() => {
    const visible = sections.map((s) => visibleSection(s, can)).filter((s) => s.groups.length)
    const last = lastPlace('_last')
    const lastSection = last ? locate(new URL(last, 'http://x'))?.section.key : undefined
    const fallback = visible.find((s) => s.key === 'work') ?? visible.find((s) => s.key !== 'inbox' && s.key !== 'settings') ?? visible[0]
    const target = last && visible.some((s) => s.key === lastSection) ? last : (fallback ? firstItem(fallback).to : '/settings/me')
    // shortcuts from the app icon (/?add=income) carry on to the page that opens
    const extra = new URLSearchParams(loc.search)
    const shortcut = extra.has('add') || extra.has('record')
    if (!shortcut && !matchMedia('(min-width: 768px)').matches) drawer.open()
    const u = new URL(target, 'http://x')
    extra.forEach((v, k) => u.searchParams.set(k, v))
    nav(u.pathname + u.search, { replace: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Start /> },
      // the old overview pages now open the first page of their section
      { path: 'money', element: <Navigate to="/money/history" replace /> },
      { path: 'plan', element: <Navigate to="/plan/tasks" replace /> },
      { path: 'money/history', element: page(() => import('@/features/money/History')) },
      { path: 'money/accounts', element: page(() => import('@/features/money/Accounts')) },
      { path: 'money/owners', element: page(() => import('@/features/money/Owners')) },
      { path: 'money/owners/:id', element: page(() => import('@/features/money/OwnerStatement')) },
      { path: 'money/distributions', element: page(() => import('@/features/money/Distributions')) },
      { path: 'money/distributions/new', element: page(() => import('@/features/money/DistributionWizard')) },
      { path: 'money/distributions/:id', element: page(() => import('@/features/money/DistributionDetail')) },
      { path: 'money/loans', element: page(() => import('@/features/money/Loans')) },
      { path: 'money/loans/:id', element: page(() => import('@/features/money/LoanDetail')) },
      { path: 'money/bills', element: page(() => import('@/features/money/Bills')) },
      { path: 'money/reports', element: page(() => import('@/features/money/Reports')) },
      { path: 'projects', element: page(() => import('@/features/projects/Projects')) },
      { path: 'projects/clients', element: page(() => import('@/features/projects/Clients')) },
      { path: 'projects/clients/:id', element: page(() => import('@/features/projects/ClientDetail')) },
      { path: 'projects/products', element: page(() => import('@/features/projects/Products')) },
      { path: 'projects/:id', element: page(() => import('@/features/projects/ProjectDetail')) },
      { path: 'ideas', element: page(() => import('@/features/ideas/Ideas')) },
      { path: 'ideas/:id', element: page(() => import('@/features/ideas/IdeaDetail')) },
      { path: 'plan/tasks', element: page(() => import('@/features/plan/Tasks')) },
      { path: 'plan/goals', element: page(() => import('@/features/plan/Goals')) },
      { path: 'plan/meetings', element: page(() => import('@/features/plan/Meetings')) },
      { path: 'plan/meetings/:id', element: page(() => import('@/features/plan/MeetingDetail')) },
      { path: 'plan/decisions', element: page(() => import('@/features/plan/Decisions')) },
      { path: 'plan/docs', element: page(() => import('@/features/plan/Docs')) },
      { path: 'plan/docs/:id', element: page(() => import('@/features/plan/DocEditor')) },
      { path: 'plan/calendar', element: page(() => import('@/features/plan/Calendar')) },
      { path: 'notifications', element: page(() => import('@/features/home/Notifications')) },
      { path: 'settings', element: <Navigate to="/settings/me" replace /> },
      { path: 'settings/:section', element: page(() => import('@/features/settings/Settings')) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
