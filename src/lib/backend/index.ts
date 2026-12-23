import type { Backend } from './types'

export * from './types'

let instance: Promise<Backend> | null = null

export function cloudConfigured() {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)
}

export function getBackend(): Promise<Backend> {
  if (!instance) {
    instance = cloudConfigured()
      ? import('./cloud').then((m) => m.createCloudBackend(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY))
      : import('./local').then((m) => m.createLocalBackend())
  }
  return instance
}
