import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, CalendarPlus, CheckSquare, FolderPlus, Lightbulb, Mic, MoreHorizontal, UserPlus } from 'lucide-react'
import { useCompany } from '@/lib/session'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { quick, useQuick, type QuickOpen } from './quick'

const TxnSheet = lazy(() => import('@/features/money/TxnSheet'))
const LoanSheet = lazy(() => import('@/features/money/LoanSheet'))
const BillSheet = lazy(() => import('@/features/money/BillSheet'))
const IdeaComposer = lazy(() => import('@/features/ideas/IdeaComposer'))
const TaskSheet = lazy(() => import('@/features/plan/TaskSheet'))
const MeetingSheet = lazy(() => import('@/features/plan/MeetingSheet'))
const GoalSheet = lazy(() => import('@/features/plan/GoalSheet'))
const ProjectSheet = lazy(() => import('@/features/projects/ProjectSheet'))
const ClientSheet = lazy(() => import('@/features/projects/ClientSheet'))

export function QuickHost() {
  const q = useQuick()
  const [last, setLast] = useState<QuickOpen | null>(null)
  useEffect(() => {
    if (q) setLast(q)
    else {
      const t = setTimeout(() => setLast(null), 450)
      return () => clearTimeout(t)
    }
  }, [q])
  const cur = q ?? last
  if (!cur || cur.type === 'search') return null
  const open = !!q && q === cur
  const onClose = () => quick.close()
  const common = { open, onClose }
  return (
    <Suspense fallback={null}>
      {cur.type === 'menu' && <NewMenu {...common} />}
      {cur.type === 'txn' && <TxnSheet key={cur.edit?.id ?? cur.kind ?? 'new'} {...common} kind={cur.kind} preset={cur.preset} edit={cur.edit} />}
      {cur.type === 'idea' && <IdeaComposer {...common} voice={cur.voice} edit={cur.edit} />}
      {cur.type === 'task' && <TaskSheet key={cur.edit?.id ?? 'new'} {...common} preset={cur.preset} edit={cur.edit} />}
      {cur.type === 'meeting' && <MeetingSheet key={cur.edit?.id ?? 'new'} {...common} preset={cur.preset} edit={cur.edit} />}
      {cur.type === 'project' && <ProjectSheet key={cur.edit?.id ?? 'new'} {...common} edit={cur.edit} preset={cur.preset} />}
      {cur.type === 'loan' && <LoanSheet key={cur.edit?.id ?? 'new'} {...common} edit={cur.edit} direction={cur.direction} />}
      {cur.type === 'bill' && <BillSheet key={cur.edit?.id ?? 'new'} {...common} edit={cur.edit} />}
      {cur.type === 'goal' && <GoalSheet key={cur.edit?.id ?? 'new'} {...common} edit={cur.edit} />}
      {cur.type === 'client' && <ClientSheet key={cur.edit?.id ?? 'new'} {...common} edit={cur.edit} />}
    </Suspense>
  )
}

function NewMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { can } = useCompany()
  const groups = [
    {
      title: 'Money',
      show: can('finance.edit'),
      items: [
        { label: 'Sale or income', icon: ArrowDownLeft, tone: 'in', run: () => quick.open({ type: 'txn', kind: 'income' }) },
        { label: 'Expense', icon: ArrowUpRight, tone: 'out', run: () => quick.open({ type: 'txn', kind: 'expense' }) },
        { label: 'Other money entry', icon: MoreHorizontal, tone: 'neutral', run: () => quick.open({ type: 'txn' }) },
      ],
    },
    {
      title: 'Ideas',
      show: can('ideas.edit'),
      items: [
        { label: 'Voice idea', icon: Mic, tone: 'warn', run: () => quick.open({ type: 'idea', voice: true }) },
        { label: 'Written idea', icon: Lightbulb, tone: 'warn', run: () => quick.open({ type: 'idea' }) },
      ],
    },
    {
      title: 'Work',
      show: can('plan.edit') || can('projects.edit'),
      items: [
        { label: 'Task', icon: CheckSquare, tone: 'info', run: () => quick.open({ type: 'task' }), hide: !can('plan.edit') },
        { label: 'Project', icon: FolderPlus, tone: 'info', run: () => quick.open({ type: 'project' }), hide: !can('projects.edit') },
        { label: 'Meeting', icon: CalendarPlus, tone: 'info', run: () => quick.open({ type: 'meeting' }), hide: !can('plan.edit') },
        { label: 'Client', icon: UserPlus, tone: 'info', run: () => quick.open({ type: 'client' }), hide: !can('projects.edit') },
      ],
    },
  ]
  const tones: Record<string, string> = {
    in: 'bg-rupee-soft text-rupee',
    out: 'bg-khata-soft text-khata',
    warn: 'bg-saffron-soft text-saffron',
    info: 'bg-indigo-soft text-indigo',
    neutral: 'bg-sunk text-slate',
  }
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title="Add something">
      <div className="flex flex-col gap-5">
        {groups.filter((g) => g.show).map((g) => (
          <div key={g.title}>
            <h3 className="mb-2 text-sm font-medium text-slate">{g.title}</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {g.items.filter((i) => !('hide' in i && i.hide)).map((i) => (
                <button
                  key={i.label}
                  type="button"
                  onClick={i.run}
                  className="flex items-center gap-3 rounded-xl bg-sheet p-3 text-left font-medium transition-colors hover:bg-sunk active:scale-[0.98]"
                >
                  <span className={cn('inline-flex size-9 items-center justify-center rounded-lg', tones[i.tone])}><i.icon className="size-[18px]" /></span>
                  <span className="text-sm leading-tight">{i.label}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  )
}
