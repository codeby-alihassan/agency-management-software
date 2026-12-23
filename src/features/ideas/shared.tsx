import type { Idea, IdeaStatus } from '@/lib/types'
import type { Tone } from '@/components/ui/bits'

export const ideaStatus: Record<IdeaStatus, { label: string; tone: Tone; group: 'open' | 'doing' | 'done' | 'shelved' }> = {
  new: { label: 'New', tone: 'warn', group: 'open' },
  discussing: { label: 'Discussing', tone: 'info', group: 'open' },
  researching: { label: 'Researching', tone: 'info', group: 'open' },
  validated: { label: 'Worth doing', tone: 'in', group: 'open' },
  planned: { label: 'Planned', tone: 'ink', group: 'doing' },
  building: { label: 'Building', tone: 'ink', group: 'doing' },
  launched: { label: 'Launched', tone: 'in', group: 'done' },
  parked: { label: 'Parked', tone: 'neutral', group: 'shelved' },
  rejected: { label: 'Dropped', tone: 'neutral', group: 'shelved' },
}
export const ideaStatusOrder = Object.keys(ideaStatus) as IdeaStatus[]

export const ideaTypes: Record<Idea['type'], string> = {
  app: 'App',
  saas: 'SaaS',
  product: 'Product',
  business: 'Business',
  strategy: 'Strategy',
  improvement: 'Improvement',
  research: 'Research',
}

/** A short title from what was said: the first sentence, at most ~8 words. */
export function titleFrom(text: string) {
  const first = text.trim().split(/(?<=[.!?۔])\s+/)[0] ?? ''
  const words = first.split(/\s+/).filter(Boolean)
  const t = words.slice(0, 8).join(' ')
  return (words.length > 8 ? t + '…' : t).replace(/[.۔]$/, '')
}
