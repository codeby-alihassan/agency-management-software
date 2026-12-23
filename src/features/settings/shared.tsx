import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/cn'
import { IconBadge } from '@/components/ui/row'

export const swatches = ['#3B5BDB', '#0CA678', '#F08C00', '#E03131', '#7048E8', '#1098AD', '#D6336C', '#495057']

/**
 * One tappable line in a settings list: an icon, a label and an optional hint under it.
 * `add` rows sit at the end of a list ("Add an account"), `danger` is for signing out.
 * Put it inside a `.ledger` panel so lines get hairlines between them.
 */
export function ActionRow({ icon, label, hint, onClick, help, tone = 'neutral', loading, disabled, trail }: {
  icon: ReactNode
  label: ReactNode
  hint?: ReactNode
  onClick: () => void
  /** long-press help key (src/help/settings.ts) */
  help?: string
  tone?: 'neutral' | 'add' | 'danger'
  loading?: boolean
  disabled?: boolean
  trail?: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-help={help}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors enabled:hover:bg-sunk/60 enabled:active:bg-sunk disabled:opacity-50"
    >
      <IconBadge tone={tone === 'add' ? 'info' : tone === 'danger' ? 'out' : 'neutral'}>
        {loading ? <Loader2 className="animate-spin" aria-hidden /> : icon}
      </IconBadge>
      <span className="min-w-0 flex-1">
        <span className={cn('block font-medium', tone === 'add' && 'text-indigo', tone === 'danger' && 'text-khata')}>{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-slate">{hint}</span>}
      </span>
      {trail}
    </button>
  )
}

/** What each permission means, grouped the way people think about them. */
export const permissionGroups: { label: string; perms: { key: string; label: string }[] }[] = [
  { label: 'Money', perms: [
    { key: 'finance.view', label: 'See money: cash, sales, expenses, profit' },
    { key: 'finance.edit', label: 'Add and edit money entries, loans and bills' },
    { key: 'finance.distribute', label: 'Split profit and pay owners' },
  ] },
  { label: 'Projects', perms: [
    { key: 'projects.view', label: 'See projects, clients and products' },
    { key: 'projects.edit', label: 'Add and change projects, clients and products' },
  ] },
  { label: 'Ideas', perms: [
    { key: 'ideas.view', label: 'See and listen to ideas' },
    { key: 'ideas.edit', label: 'Add ideas, record voice notes, vote' },
  ] },
  { label: 'Plan', perms: [
    { key: 'plan.view', label: 'See tasks, meetings, goals and plans' },
    { key: 'plan.edit', label: 'Add and change tasks, meetings, goals and plans' },
  ] },
  { label: 'Admin', perms: [
    { key: 'settings.manage', label: 'Company settings, money accounts and categories' },
    { key: 'people.manage', label: 'People, roles and owners' },
    { key: 'audit.view', label: 'See the full history of changes' },
  ] },
]

export function hasPerm(perms: string[], p: string) {
  return perms.includes('*') || perms.includes(p) || perms.includes(`${p.split('.')[0]}.*`)
}

/** Turns wildcards into the full list, so a role can be edited one permission at a time. */
export function expandPerms(perms: string[]) {
  return permissionGroups.flatMap((g) => g.perms.map((p) => p.key)).filter((k) => hasPerm(perms, k))
}
