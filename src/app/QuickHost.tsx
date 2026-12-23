import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowUpRight, CalendarPlus, CheckSquare, Code, Crosshair, FilePlus, FolderPlus, Gavel, HandCoins,
  Landmark, Lightbulb, ListChecks, Loader2, Map as MapIcon, Mic, MoreHorizontal, Receipt, Scale, StickyNote, Target, UserPlus, type LucideIcon,
} from 'lucide-react'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { today } from '@/lib/dates'
import type { Doc } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/field'
import { Empty } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { docKinds } from '@/features/plan/shared'
import { locate, type SectionKey } from './nav'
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
      {cur.type === 'idea' && <IdeaComposer key={cur.edit?.id ?? (cur.voice ? 'voice' : 'new')} {...common} voice={cur.voice} edit={cur.edit} />}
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

// ───────────────────────────── the New menu

type Tone = 'in' | 'out' | 'warn' | 'info' | 'plum' | 'neutral'
const tones: Record<Tone, string> = {
  in: 'bg-rupee-soft text-rupee',
  out: 'bg-khata-soft text-khata',
  warn: 'bg-saffron-soft text-saffron',
  info: 'bg-indigo-soft text-indigo',
  plum: 'bg-plum-soft text-plum',
  neutral: 'bg-sunk text-slate',
}

interface Choice {
  key: string
  label: string
  hint: string
  icon: LucideIcon
  tone: Tone
  /** long-press help key (src/help/quick.ts) */
  help: string
  show: boolean
  run: () => void
}

const docOrder: Doc['kind'][] = ['strategy', 'roadmap', 'dev_plan', 'sop', 'note']
const docIcons: Record<Doc['kind'], LucideIcon> = { strategy: Crosshair, roadmap: MapIcon, dev_plan: Code, sop: ListChecks, note: StickyNote }
const docHints: Record<Doc['kind'], string> = {
  strategy: 'Where the business is going, and how',
  roadmap: 'What happens this month, next and later',
  dev_plan: 'Plan a product: problem, users, features',
  sop: 'The steps for a job you do again and again',
  note: 'A blank page for anything',
}

type Step = 'list' | 'decision' | 'doc'
const blankDecision = () => ({ title: '', details: '', decided_on: today() })

/**
 * Everything you can add, as one vertical list grouped like the app's sections. The section you
 * are in comes first. A decision is written and a document started right here, as a second step.
 */
function NewMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { can } = useCompany()
  const nav = useNavigate()
  const loc = useLocation()
  const [step, setStep] = useState<Step>('list')
  const [decision, setDecision] = useState(blankDecision)
  // every time the menu opens it starts from the list again
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setStep('list')
      setDecision(blankDecision())
    }
  }
  const saveDecision = useAction('save_decision', { success: 'Decision recorded', onSuccess: onClose })
  const createDoc = useAction<Doc>('save_doc', { onSuccess: (d) => { onClose(); nav(`/plan/docs/${d.id}?edit=1`) } })
  const go = (o: QuickOpen) => () => quick.open(o)
  const here: SectionKey | undefined = locate(loc)?.section.key

  const groups: { key: SectionKey; title: string; items: Choice[] }[] = [
    {
      key: 'work', title: 'Work', items: [
        { key: 'task', label: 'Task', hint: 'Something to do, with a due date', icon: CheckSquare, tone: 'info', help: 'quick.task', show: can('plan.edit'), run: go({ type: 'task' }) },
        { key: 'meeting', label: 'Meeting', hint: 'When, who comes, and what to talk about', icon: CalendarPlus, tone: 'info', help: 'quick.meeting', show: can('plan.edit'), run: go({ type: 'meeting' }) },
        { key: 'project', label: 'Project', hint: 'Work for a client, with its payments', icon: FolderPlus, tone: 'info', help: 'quick.project', show: can('projects.edit'), run: go({ type: 'project' }) },
        { key: 'client', label: 'Client', hint: 'Someone you work for or sell to', icon: UserPlus, tone: 'info', help: 'quick.client', show: can('projects.edit'), run: go({ type: 'client' }) },
      ],
    },
    {
      key: 'money', title: 'Money', items: [
        { key: 'income', label: 'Sale or income', hint: 'Money that came in', icon: ArrowDownLeft, tone: 'in', help: 'quick.income', show: can('finance.edit'), run: go({ type: 'txn', kind: 'income' }) },
        { key: 'expense', label: 'Expense', hint: 'Money the company spent', icon: ArrowUpRight, tone: 'out', help: 'quick.expense', show: can('finance.edit'), run: go({ type: 'txn', kind: 'expense' }) },
        { key: 'transfer', label: 'Move between accounts', hint: 'Like cash paid into the bank', icon: ArrowLeftRight, tone: 'neutral', help: 'quick.transfer', show: can('finance.edit'), run: go({ type: 'txn', kind: 'transfer' }) },
        { key: 'bill', label: 'Bill', hint: 'A payment to remember, once or monthly', icon: Receipt, tone: 'warn', help: 'quick.bill', show: can('finance.edit'), run: go({ type: 'bill' }) },
        { key: 'borrowed', label: 'Borrowed money', hint: 'A loan the company will pay back', icon: Landmark, tone: 'in', help: 'quick.borrowed', show: can('finance.edit'), run: go({ type: 'txn', kind: 'loan_in' }) },
        { key: 'lent', label: 'Lent money', hint: 'Given to someone, to come back later', icon: HandCoins, tone: 'out', help: 'quick.lent', show: can('finance.edit'), run: go({ type: 'txn', kind: 'credit_out' }) },
        { key: 'split', label: 'Profit split', hint: 'Share the profit between the owners', icon: Scale, tone: 'neutral', help: 'quick.split', show: can('finance.distribute'), run: () => { onClose(); nav('/money/distributions/new') } },
        { key: 'other', label: 'Other money entry', hint: 'Owner money, reserve and the rest', icon: MoreHorizontal, tone: 'neutral', help: 'quick.other', show: can('finance.edit'), run: go({ type: 'txn' }) },
      ],
    },
    {
      key: 'ideas', title: 'Ideas', items: [
        { key: 'voice', label: 'Record a voice idea', hint: 'Just speak, no typing needed', icon: Mic, tone: 'warn', help: 'quick.voice', show: can('ideas.edit'), run: go({ type: 'idea', voice: true }) },
        { key: 'write', label: 'Write an idea', hint: 'Type it out, with a title and details', icon: Lightbulb, tone: 'warn', help: 'quick.write', show: can('ideas.edit'), run: go({ type: 'idea' }) },
      ],
    },
    {
      key: 'plans', title: 'Plans', items: [
        { key: 'goal', label: 'Goal', hint: 'A target to reach by a date', icon: Target, tone: 'plum', help: 'quick.goal', show: can('plan.edit'), run: go({ type: 'goal' }) },
        { key: 'decision', label: 'Decision', hint: 'Write down what you agreed on', icon: Gavel, tone: 'plum', help: 'quick.decision', show: can('plan.edit'), run: () => setStep('decision') },
        { key: 'doc', label: 'Document', hint: 'A strategy, roadmap, plan or note', icon: FilePlus, tone: 'plum', help: 'quick.doc', show: can('plan.edit'), run: () => setStep('doc') },
      ],
    },
  ]
  const shown = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.show) }))
    .filter((g) => g.items.length > 0)
    .sort((a, b) => Number(b.key === here) - Number(a.key === here))

  const back = () => setStep('list')
  const title = step === 'decision' ? <StepTitle onBack={back}>Record a decision</StepTitle>
    : step === 'doc' ? <StepTitle onBack={back}>New document</StepTitle>
    : 'Add something'
  const description = step === 'decision' ? 'So nobody has to remember who said what.'
    : step === 'doc' ? 'Pick a kind. It starts with headings you fill in.'
    : undefined
  const footer = step === 'decision' ? (
    <Button variant="primary" size="lg" block loading={saveDecision.isPending} disabled={!decision.title.trim()}
      onClick={() => saveDecision.mutate({ title: decision.title.trim(), details: decision.details.trim() || null, decided_on: decision.decided_on || today() })}>
      Record decision
    </Button>
  ) : undefined

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={title} description={description} footer={footer}>
      {step === 'list' && (shown.length > 0 ? (
        <div className="flex flex-col gap-5">
          {shown.map((g) => (
            <section key={g.key}>
              <h3 className="mb-2 px-1 text-sm font-medium text-slate">{g.title}</h3>
              <div className="ledger overflow-hidden rounded-2xl bg-sheet">
                {g.items.map((i) => <ChoiceRow key={i.key} icon={i.icon} label={i.label} hint={i.hint} tone={i.tone} help={i.help} onClick={i.run} />)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <Empty title="Nothing to add with your role">Your role lets you look at things, but not add them. Ask an admin if you need to add something.</Empty>
      ))}

      {step === 'decision' && (
        <div className="flex flex-col gap-4">
          <Input label="What did you decide?" value={decision.title} onChange={(e) => setDecision({ ...decision, title: e.target.value })} placeholder="We decided to…" autoFocus />
          <Textarea label="Why, and any conditions" value={decision.details} onChange={(e) => setDecision({ ...decision, details: e.target.value })} rows={3} placeholder="Optional" />
          <Input label="Decided on" type="date" value={decision.decided_on} max={today()} onChange={(e) => setDecision({ ...decision, decided_on: e.target.value })} />
        </div>
      )}

      {step === 'doc' && (
        <div className="ledger overflow-hidden rounded-2xl bg-sheet">
          {docOrder.map((k) => (
            <ChoiceRow key={k} icon={docIcons[k]} label={docKinds[k].label} hint={docHints[k]} tone="plum" help={`quick.doc.${k}`}
              loading={createDoc.isPending && createDoc.variables?.kind === k} disabled={createDoc.isPending}
              onClick={() => createDoc.mutate({ title: `New ${docKinds[k].label.toLowerCase()}`, kind: k, status: 'draft', body: docKinds[k].template })} />
          ))}
        </div>
      )}
    </Sheet>
  )
}

/** A second-step title with a way back to the list. */
function StepTitle({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return (
    <span className="-ml-2 flex items-center gap-1">
      <button type="button" onClick={onBack} aria-label="Back to everything you can add" data-help="quick.back"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-slate hover:bg-sunk hover:text-ink">
        <ArrowLeft className="size-5" />
      </button>
      <span className="min-w-0 truncate">{children}</span>
    </span>
  )
}

function ChoiceRow({ icon: Icon, label, hint, tone, help, onClick, loading, disabled }: {
  icon: LucideIcon
  label: string
  hint: string
  tone: Tone
  help: string
  onClick: () => void
  loading?: boolean
  disabled?: boolean
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-busy={loading || undefined} data-help={help}
      className={cn('flex w-full items-center gap-3 px-4 py-3 text-left transition-colors enabled:hover:bg-sunk/60 enabled:active:bg-sunk', !loading && 'disabled:opacity-60')}>
      <span className={cn('inline-flex size-9 shrink-0 items-center justify-center rounded-full', tones[tone])}>
        {loading ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : <Icon className="size-[18px]" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-slate">{hint}</span>
      </span>
    </button>
  )
}
