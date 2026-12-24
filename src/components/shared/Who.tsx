import { ChevronRight } from 'lucide-react'
import { useCompany } from '@/lib/session'
import { setActingOwner, useActingOwner } from '@/lib/acting'
import type { Owner } from '@/lib/types'
import { Avatar } from '@/components/ui/bits'
import { Logo } from '@/app/Splash'

/** The person using this device: the owner they said they are, else the sign-in itself. */
export function useWho() {
  const { me, owners } = useCompany()
  const picked = useActingOwner()
  // an owner with a sign-in of their own does their work from there
  const choices = owners.filter((o) => o.status === 'active' && (!o.member_id || o.member_id === me.id))
  const owner = choices.find((o) => o.id === picked)
  return {
    choices,
    canChoose: choices.length > 1,
    mustChoose: choices.length > 1 && !owner,
    current: owner,
    name: owner?.name ?? me.full_name,
    color: owner?.color ?? me.color,
  }
}

export function WhoList({ choices, onPick }: { choices: Owner[]; onPick?: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      {choices.map((o) => (
        <button key={o.id} type="button" data-help="common.owner" onClick={() => { setActingOwner(o.id); onPick?.() }}
          className="flex w-full items-center gap-4 rounded-2xl border border-rule bg-sheet p-4 text-left shadow-(--shadow) transition-transform active:scale-[0.98]">
          <Avatar name={o.name} color={o.color} size={48} />
          <span className="min-w-0 flex-1 truncate text-lg font-semibold">{o.name}</span>
          <ChevronRight className="size-5 shrink-0 text-faint" />
        </button>
      ))}
    </div>
  )
}

/** Asked once on each device, before the app opens. */
export function WhoScreen() {
  const { choices } = useWho()
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6 py-10">
      <Logo size={52} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Aap kaun hain?</h1>
        <p className="mt-1 text-slate">Yeh sirf ek baar poocha jayega. Aap ke har kaam par yehi naam aayega.</p>
      </div>
      <WhoList choices={choices} />
    </main>
  )
}
