import { QueryClient, useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AppError, getBackend } from './backend'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      gcTime: 30 * 60_000,
      retry: (n, e) => n < 2 && (e as AppError)?.code === 'offline',
      refetchOnWindowFocus: true,
    },
    mutations: { retry: false },
  },
})

export async function call<T>(name: string, p?: unknown): Promise<T> {
  const b = await getBackend()
  return b.rpc<T>(name, p)
}

export function useApi<T>(name: string, p?: Record<string, unknown> | null, opts?: Omit<UseQueryOptions<T, AppError>, 'queryKey' | 'queryFn'>) {
  return useQuery<T, AppError>({
    queryKey: [name, p ?? {}],
    queryFn: () => call<T>(name, p ?? {}),
    enabled: p !== null && (opts?.enabled ?? true),
    ...opts,
  })
}

export function useAction<T = unknown, P = Record<string, unknown>>(name: string, opts: {
  success?: string | ((r: T, p: P) => string | null)
  onSuccess?: (r: T, p: P) => void
  silent?: boolean
} = {}) {
  const qc = useQueryClient()
  return useMutation<T, AppError, P>({
    mutationFn: (p) => call<T>(name, p),
    onSuccess: (r, p) => {
      qc.invalidateQueries()
      const msg = typeof opts.success === 'function' ? opts.success(r, p) : opts.success
      if (msg) toast.success(msg)
      opts.onSuccess?.(r, p)
    },
    onError: (e) => {
      if (!opts.silent) toast.error(e.message)
    },
  })
}
