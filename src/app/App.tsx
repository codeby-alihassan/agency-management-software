import { lazy, Suspense } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { RouterProvider } from 'react-router'
import { queryClient } from '@/lib/api'
import { SessionProvider, useBackendQuery } from '@/lib/session'
import { ConfirmProvider } from '@/components/ui/confirm'
import { Splash, Fatal } from './Splash'
import { router } from './routes'

const SignIn = lazy(() => import('@/features/auth/SignIn'))
const Setup = lazy(() => import('@/features/auth/Setup'))
const NoAccess = lazy(() => import('@/features/auth/NoAccess'))
const ChangePassword = lazy(() => import('@/features/auth/ChangePassword'))

function Root() {
  const b = useBackendQuery()
  if (b.isLoading) return <Splash />
  if (b.error || !b.data) return <Fatal error={b.error} />
  const backend = b.data
  return (
    <SessionProvider
      backend={backend}
      render={({ loading, error, session }) => {
        if (loading) return <Splash />
        if (error || !session) return <Fatal error={error} retry={() => queryClient.invalidateQueries()} />
        if (!session.authenticated) return <Suspense fallback={<Splash />}><SignIn backend={backend} /></Suspense>
        if (session.must_change_password) return <Suspense fallback={<Splash />}><ChangePassword backend={backend} /></Suspense>
        if (!session.member) {
          return (
            <Suspense fallback={<Splash />}>
              {session.can_setup ? <Setup backend={backend} /> : <NoAccess backend={backend} disabled={!!session.disabled} />}
            </Suspense>
          )
        }
        return null
      }}
    >
      <RouterProvider router={router} />
    </SessionProvider>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfirmProvider>
        <Root />
        <Toaster position="top-center" offset={16} mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 12px)' }} toastOptions={{ duration: 3500 }} />
      </ConfirmProvider>
    </QueryClientProvider>
  )
}
