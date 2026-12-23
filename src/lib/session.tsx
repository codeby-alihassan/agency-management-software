import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getBackend, type Backend } from './backend'
import { setMoneyDefaults } from './money'
import type { Session } from './types'

export function hasPerm(perms: string[] | undefined, p: string) {
  if (!perms) return false
  if (perms.includes('*') || perms.includes(p)) return true
  const mod = p.split('.')[0]
  if (perms.includes(`${mod}.*`)) return true
  // edit or distribute implies view
  if (p.endsWith('.view')) return perms.some((x) => x.startsWith(mod + '.'))
  return false
}

interface Ctx {
  backend: Backend
  session: Session
  can: (p: string) => boolean
  refresh: () => void
}
const SessionCtx = createContext<Ctx | null>(null)

export function useSession() {
  const c = useContext(SessionCtx)
  if (!c) throw new Error('useSession outside provider')
  return c
}

/** For screens that only render after setup: everything is guaranteed present. */
export function useCompany() {
  const { session, can, backend } = useSession()
  return {
    can,
    backend,
    me: session.member!,
    company: session.company!,
    members: session.members ?? [],
    roles: session.roles ?? [],
    owners: session.owners ?? [],
    accounts: session.accounts ?? [],
    categories: session.categories ?? [],
  }
}

export function useBackendQuery() {
  return useQuery({ queryKey: ['__backend'], queryFn: getBackend, staleTime: Infinity, gcTime: Infinity, retry: false })
}

export function SessionProvider({ backend, children, render }: {
  backend: Backend
  children: ReactNode
  render: (s: { loading: boolean; error: Error | null; session: Session | undefined }) => ReactNode | null
}) {
  const qc = useQueryClient()
  const q = useQuery<Session, Error>({ queryKey: ['session', {}], queryFn: () => backend.rpc<Session>('session'), staleTime: 60_000 })
  useEffect(() => backend.auth.onChange(() => qc.invalidateQueries()), [backend, qc])

  const s = q.data
  useEffect(() => {
    if (s?.company) setMoneyDefaults(s.company.base_currency, s.company.number_format)
  }, [s?.company])

  // live updates: refetch whatever is on screen when anyone changes something
  const cid = s?.company?.id
  useEffect(() => {
    if (!cid) return
    let t: ReturnType<typeof setTimeout> | undefined
    const off = backend.subscribe(cid, () => {
      clearTimeout(t)
      t = setTimeout(() => qc.invalidateQueries(), 250)
    })
    return () => {
      clearTimeout(t)
      off()
    }
  }, [backend, cid, qc])

  const value = useMemo<Ctx | null>(
    () => (s ? { backend, session: s, can: (p) => hasPerm(s.permissions, p), refresh: () => qc.invalidateQueries() } : null),
    [backend, s, qc],
  )
  const gate = render({ loading: q.isLoading, error: q.error, session: s })
  if (gate) return <>{gate}</>
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>
}
