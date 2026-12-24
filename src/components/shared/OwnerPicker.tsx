import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useSession } from '@/lib/session'
import { setActingOwner, useActingOwner } from '@/lib/acting'
import { Avatar } from '@/components/ui/bits'

/** "Who is doing this?" Hidden when there is only one owner it could be. */
export function OwnerPicker({ className, label = 'Owner: who is doing this?' }: { className?: string; label?: string }) {
  const { session } = useSession()
  const picked = useActingOwner()
  const me = session.member?.id
  // an owner with a sign-in of their own does their work from there
  const owners = (session.owners ?? []).filter((o) => o.status === 'active' && (!o.member_id || o.member_id === me))
  if (owners.length < 2) return null
  const current = owners.find((o) => o.id === picked) ?? owners.find((o) => o.member_id === me)
  return (
    <div className={className} data-help="common.owner">
      <p className="mb-1.5 text-sm text-slate">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {owners.map((o) => {
          const on = o.id === current?.id
          return (
            <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setActingOwner(o.id)}
              className={cn('flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5 text-sm font-medium transition-colors',
                on ? 'border-indigo bg-indigo-soft text-ink' : 'border-rule-strong bg-sheet text-slate hover:text-ink')}>
              <Avatar name={o.name} color={o.color} size={22} />
              <span className="min-w-0 flex-1 truncate text-left">{o.name}</span>
              {on && <Check className="size-4 shrink-0 text-indigo" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
