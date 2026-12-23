import type { Idea, IdeaStatus } from '@/lib/types'
import type { Tone } from '@/components/ui/bits'
import { sectionByKey } from '@/app/nav'

/** The lists in the Ideas menu that an idea can be in, by its status. */
export type IdeaGroup = 'open' | 'doing' | 'done' | 'shelved'
export const ideaGroups: IdeaGroup[] = ['open', 'doing', 'done', 'shelved']

export const ideaStatus: Record<IdeaStatus, { label: string; hint: string; tone: Tone; group: IdeaGroup }> = {
  new: { label: 'New', hint: 'Just added. Nobody has looked into it yet.', tone: 'warn', group: 'open' },
  discussing: { label: 'Discussing', hint: 'You’re talking it through together.', tone: 'info', group: 'open' },
  researching: { label: 'Researching', hint: 'Checking the market, the cost or the tech.', tone: 'info', group: 'open' },
  validated: { label: 'Worth doing', hint: 'You agree it’s worth doing.', tone: 'in', group: 'open' },
  planned: { label: 'Planned', hint: 'It’s on the plan. Work hasn’t started.', tone: 'ink', group: 'doing' },
  building: { label: 'Building', hint: 'Work has started.', tone: 'ink', group: 'doing' },
  launched: { label: 'Launched', hint: 'It’s out and live.', tone: 'in', group: 'done' },
  parked: { label: 'Parked', hint: 'A good idea, but not for now.', tone: 'neutral', group: 'shelved' },
  rejected: { label: 'Dropped', hint: 'You decided not to do it.', tone: 'neutral', group: 'shelved' },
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

/** The menu's name for one of the Ideas pages ("Open ideas", "In progress", "Not heard yet"…). */
export function ideaPageLabel(key: IdeaGroup | 'all' | 'unheard') {
  return sectionByKey('ideas').groups.flatMap((g) => g.items).find((i) => i.key === key)?.label ?? 'Ideas'
}

// The list an idea was opened from, so "back" returns to that same list and filter.
const LIST_KEY = 'cos.ideas.list'
export function rememberIdeasList(to: string) {
  try {
    sessionStorage.setItem(LIST_KEY, to)
  } catch {
    /* storage blocked */
  }
}
export function ideasListPath() {
  try {
    return sessionStorage.getItem(LIST_KEY) ?? '/ideas'
  } catch {
    return '/ideas'
  }
}

/** A short title from what was said: the first sentence, at most ~8 words. */
export function titleFrom(text: string) {
  const first = text.trim().split(/(?<=[.!?۔])\s+/)[0] ?? ''
  const words = first.split(/\s+/).filter(Boolean)
  const t = words.slice(0, 8).join(' ')
  return (words.length > 8 ? t + '…' : t).replace(/[.۔]$/, '')
}
