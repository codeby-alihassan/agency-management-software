import { lazy, Suspense, type ComponentType } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from './AppShell'
import { RowsSkeleton } from '@/components/ui/bits'

function page(load: () => Promise<{ default: ComponentType }>) {
  const C = lazy(load)
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 pt-20 md:px-8"><RowsSkeleton rows={6} /></div>}>
      <C />
    </Suspense>
  )
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: page(() => import('@/features/home/Home')) },
      { path: 'money', element: page(() => import('@/features/money/MoneyHome')) },
      { path: 'money/history', element: page(() => import('@/features/money/History')) },
      { path: 'money/distributions', element: page(() => import('@/features/money/Distributions')) },
      { path: 'money/distributions/new', element: page(() => import('@/features/money/DistributionWizard')) },
      { path: 'money/distributions/:id', element: page(() => import('@/features/money/DistributionDetail')) },
      { path: 'money/owners/:id', element: page(() => import('@/features/money/OwnerStatement')) },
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
      { path: 'plan', element: page(() => import('@/features/plan/PlanHome')) },
      { path: 'plan/tasks', element: page(() => import('@/features/plan/Tasks')) },
      { path: 'plan/goals', element: page(() => import('@/features/plan/Goals')) },
      { path: 'plan/meetings', element: page(() => import('@/features/plan/Meetings')) },
      { path: 'plan/meetings/:id', element: page(() => import('@/features/plan/MeetingDetail')) },
      { path: 'plan/decisions', element: page(() => import('@/features/plan/Decisions')) },
      { path: 'plan/docs', element: page(() => import('@/features/plan/Docs')) },
      { path: 'plan/docs/:id', element: page(() => import('@/features/plan/DocEditor')) },
      { path: 'plan/calendar', element: page(() => import('@/features/plan/Calendar')) },
      { path: 'notifications', element: page(() => import('@/features/home/Notifications')) },
      { path: 'settings', element: page(() => import('@/features/settings/Settings')) },
      { path: 'settings/:section', element: page(() => import('@/features/settings/Settings')) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
