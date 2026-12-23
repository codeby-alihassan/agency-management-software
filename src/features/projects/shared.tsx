import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import type { Member, Project, ProjectDeal, ProjectStatus } from '@/lib/types'
import { useAction } from '@/lib/api'
import { cn } from '@/lib/cn'
import { Avatar, ChoiceList, type Tone } from '@/components/ui/bits'
import { Sheet } from '@/components/ui/sheet'

export type ProjectGroup = 'pipeline' | 'work' | 'done'

export const projectStatus: Record<ProjectStatus, { label: string; tone: Tone; group: ProjectGroup; hint: string }> = {
  lead: { label: 'Lead', tone: 'neutral', group: 'pipeline', hint: 'Someone asked about it, nothing sent yet' },
  proposal: { label: 'Proposal sent', tone: 'info', group: 'pipeline', hint: 'Price or proposal sent, waiting to hear back' },
  negotiation: { label: 'Negotiating', tone: 'warn', group: 'pipeline', hint: 'Agreeing on price and scope' },
  planned: { label: 'Planned', tone: 'neutral', group: 'work', hint: 'Won, work starts soon' },
  active: { label: 'In progress', tone: 'info', group: 'work', hint: 'Being built now' },
  on_hold: { label: 'On hold', tone: 'warn', group: 'work', hint: 'Paused for now' },
  delivered: { label: 'Delivered', tone: 'in', group: 'done', hint: 'Handed over to the client' },
  maintenance: { label: 'Maintenance', tone: 'in', group: 'done', hint: 'Delivered, and we look after it' },
  closed: { label: 'Closed', tone: 'neutral', group: 'done', hint: 'Finished, nothing left to do' },
  lost: { label: 'Lost', tone: 'out', group: 'done', hint: 'The client didn’t go ahead' },
}
export const statusOrder = Object.keys(projectStatus) as ProjectStatus[]

export const projectGroups: { key: ProjectGroup; label: string }[] = [
  { key: 'pipeline', label: 'Pipeline' },
  { key: 'work', label: 'In work' },
  { key: 'done', label: 'Done' },
]

/** The usual next stage, offered as a quick "Move to …" on each project. */
export const nextStatus: Partial<Record<ProjectStatus, ProjectStatus>> = {
  lead: 'proposal',
  proposal: 'negotiation',
  negotiation: 'planned',
  planned: 'active',
  active: 'delivered',
  on_hold: 'active',
  delivered: 'closed',
  maintenance: 'closed',
}

export const projectCategories = ['Website', 'Online store', 'Mobile app', 'Web app', 'POS system', 'Desktop app', 'Design', 'Marketing', 'Consulting', 'Other']

export const projectDeals: Record<ProjectDeal, string> = {
  custom: 'Custom build for a client',
  product: 'One of our products',
  saas: 'Subscription (SaaS)',
  maintenance: 'Maintenance / support',
  internal: 'Internal, for ourselves',
}

/**
 * Pick a project's stage from a vertical list, grouped the way the menu groups projects.
 * Choosing one saves straight away and closes the sheet.
 */
export function StageSheet({ project, open, onClose }: { project: Project | null; open: boolean; onClose: () => void }) {
  // the stage just tapped, shown as chosen until the saved project comes back with it
  const [picked, setPicked] = useState<{ to: ProjectStatus; from: ProjectStatus } | null>(null)
  const save = useAction<Project, { id: string; version: number; status: ProjectStatus }>('save_project', {
    success: (_r, p) => `Moved to ${projectStatus[p.status].label}`,
    onSuccess: () => onClose(),
  })
  const status = project?.status
  useEffect(() => {
    if (picked && status === picked.to) setPicked(null)
  }, [picked, status])
  if (!project) return null
  const value = picked && picked.from === project.status ? picked.to : project.status
  const choose = (s: ProjectStatus) => {
    if (save.isPending) return
    if (s === project.status) {
      onClose()
      return
    }
    setPicked({ to: s, from: project.status })
    save.mutate({ id: project.id, version: project.version, status: s }, { onError: () => setPicked(null) })
  }
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title="Change stage" description={project.name}>
      <div className="flex flex-col gap-5">
        {projectGroups.map((g) => (
          <div key={g.key}>
            <p className="mb-1.5 px-1 text-sm font-medium text-slate">{g.label}</p>
            <ChoiceList<ProjectStatus>
              label={g.label}
              value={value}
              onChange={choose}
              options={statusOrder.filter((s) => projectStatus[s].group === g.key).map((s) => ({
                value: s,
                label: projectStatus[s].label,
                hint: projectStatus[s].hint,
                help: `work.stage.${s}`,
              }))}
            />
          </div>
        ))}
      </div>
    </Sheet>
  )
}

/** Choose several people from a vertical list (who's coming, who's on the team). */
export function PeopleChecklist({ people, value, onChange, meId, label }: {
  people: Pick<Member, 'id' | 'full_name' | 'color'>[]
  value: string[]
  onChange: (ids: string[]) => void
  meId?: string
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="ledger overflow-hidden rounded-2xl bg-sheet">
      {people.map((m) => {
        const on = value.includes(m.id)
        return (
          <button
            key={m.id}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => onChange(on ? value.filter((x) => x !== m.id) : [...value, m.id])}
            className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-sunk/60', on && 'bg-sunk/40')}
          >
            <Avatar name={m.full_name} color={m.color} size={28} />
            <span className={cn('min-w-0 flex-1 truncate', on && 'font-medium')}>
              {m.full_name}{m.id === meId && <span className="font-normal text-faint"> (you)</span>}
            </span>
            <span aria-hidden className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors', on ? 'border-indigo bg-indigo text-on-ink' : 'border-rule-strong')}>
              {on && <Check className="size-3.5" strokeWidth={3} />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
