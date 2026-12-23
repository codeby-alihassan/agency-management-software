import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { FileText, Plus, type LucideIcon } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDesktop } from '@/lib/hooks'
import { ago } from '@/lib/dates'
import type { Doc } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { ChoiceList, Chip, Empty, RowsSkeleton } from '@/components/ui/bits'
import { IconBadge } from '@/components/ui/row'
import { Input } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import { isUrdu } from '@/components/shared/VoiceNote'
import { sectionByKey } from '@/app/nav'
import { cn } from '@/lib/cn'
import { docKinds } from './shared'

type Kind = Doc['kind']
const kinds = Object.keys(docKinds) as Kind[]

const about: Record<Kind | 'all', { sub: string; empty: string; noun: string }> = {
  all: { sub: 'Strategies, roadmaps, product plans and how-tos, written together.', empty: 'Nothing written yet', noun: 'document' },
  strategy: { sub: 'Where the business is going, and how you get there.', empty: 'No strategy yet', noun: 'strategy' },
  roadmap: { sub: 'What you’ll build or do, month by month.', empty: 'No roadmaps yet', noun: 'roadmap' },
  dev_plan: { sub: 'Plans for building an app or a product.', empty: 'No development plans yet', noun: 'development plan' },
  sop: { sub: 'Step-by-step ways of doing regular work.', empty: 'No how-tos yet', noun: 'how-to' },
  note: { sub: 'Anything else worth writing down.', empty: 'No notes yet', noun: 'note' },
}

// the menu's own label and icon for each kind, so the page and the menu always agree
const menuItems = sectionByKey('plans').groups.flatMap((g) => g.items)
const menuItem = (k: Kind | 'all') => menuItems.find((i) => i.key === (k === 'all' ? 'docs' : k))
const kindIcon = (k: Kind): LucideIcon => menuItem(k)?.icon ?? FileText

const LIST_KEY = 'cos.docs.list'
/** The documents list last opened (All documents, Roadmaps…), for the back arrow on a document. */
export function docsListPath() {
  try {
    return sessionStorage.getItem(LIST_KEY) ?? '/plan/docs'
  } catch {
    return '/plan/docs'
  }
}

/** Written plans. Which kind comes from the address (?kind=roadmap), set by the menu. */
export default function Docs() {
  const { can } = useCompany()
  const desktop = useDesktop()
  const loc = useLocation()
  const [params] = useSearchParams()
  const k = params.get('kind') as Kind | null
  const kind: Kind | 'all' = k && kinds.includes(k) ? k : 'all'
  const list = useApi<Doc[]>('list_docs', kind === 'all' ? {} : { kind })
  const docs = list.data ?? []
  const edit = can('plan.edit')
  const [sheet, setSheet] = useState({ n: 0, open: false, kind: 'note' as Kind })
  const startNew = (preset: Kind) => setSheet((s) => ({ n: s.n + 1, open: true, kind: preset }))
  const here: Kind = kind === 'all' ? 'note' : kind

  useEffect(() => {
    try {
      sessionStorage.setItem(LIST_KEY, loc.pathname + loc.search)
    } catch {
      /* storage blocked */
    }
  }, [loc.pathname, loc.search])

  return (
    <Page>
      <PageHeader
        title={menuItem(kind)?.label ?? 'Documents'}
        sub={about[kind].sub}
        actions={edit && (desktop
          ? <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => startNew(here)} data-help="plans.doc.new">New document</Button>
          : <IconButton label="New document" onClick={() => startNew(here)} data-help="plans.doc.new"><Plus className="size-5" /></IconButton>)}
      />

      {list.isPending ? <RowsSkeleton /> : docs.length === 0 ? (
        <Empty icon={<FileText />} title={about[kind].empty}
          action={edit && (kind === 'all'
            ? <Button variant="primary" onClick={() => startNew('strategy')}>Start a strategy</Button>
            : <Button variant="primary" onClick={() => startNew(kind)}>Write a {about[kind].noun}</Button>)}>
          {kind === 'all' ? 'Write down where the business is going, so both of you are working from the same plan.' : about[kind].sub}
        </Empty>
      ) : (
        <ul className="ledger overflow-hidden rounded-2xl bg-sheet">
          {docs.map((d) => {
            const Icon = kindIcon(d.kind)
            return (
              <li key={d.id}>
                <Link to={`/plan/docs/${d.id}`} className="flex gap-3 px-4 py-3.5 transition-colors hover:bg-sunk/60 active:bg-sunk">
                  <IconBadge className="mt-0.5"><Icon /></IconBadge>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <p dir="auto" className={cn('min-w-0 flex-1 leading-snug font-semibold break-words', isUrdu(d.title) && 'urdu text-lg font-normal leading-loose')}>{d.title}</p>
                      {d.status !== 'active' && <Chip tone={d.status === 'draft' ? 'warn' : 'neutral'}>{d.status === 'draft' ? 'Draft' : 'Archived'}</Chip>}
                    </div>
                    {d.excerpt && <p dir="auto" className={cn('mt-0.5 line-clamp-2 text-sm text-slate', isUrdu(d.excerpt) && 'urdu text-base leading-loose')}>{d.excerpt}</p>}
                    <p className="mt-1.5 text-xs text-faint">
                      {kind === 'all' && `${docKinds[d.kind].label} · `}Edited {ago(d.updated_at)}{d.updated_by_name ? ` by ${d.updated_by_name}` : ''}
                    </p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {sheet.n > 0 && <NewDocSheet key={sheet.n} open={sheet.open} initial={sheet.kind} onClose={() => setSheet((s) => ({ ...s, open: false }))} />}
    </Page>
  )
}

/** Pick the kind (the page's own kind is already picked) and an optional title, then start writing. */
function NewDocSheet({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: Kind }) {
  const nav = useNavigate()
  const [kind, setKind] = useState<Kind>(initial)
  const [title, setTitle] = useState('')
  const create = useAction<Doc>('save_doc', { onSuccess: (d) => { onClose(); nav(`/plan/docs/${d.id}?edit=1`) } })
  const fallback = `New ${about[kind].noun}`
  const go = () => {
    if (!create.isPending) create.mutate({ title: title.trim() || fallback, kind, status: 'draft', body: docKinds[kind].template })
  }
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title="New document"
      footer={<Button variant="primary" size="lg" block loading={create.isPending} onClick={go}>Create and start writing</Button>}>
      <div className="flex flex-col gap-4">
        <Input label="Title" dir="auto" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go() }}
          placeholder={fallback} hint="You can change it any time." className={cn(isUrdu(title) && 'urdu')} />
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate">Kind</p>
          <ChoiceList<Kind>
            label="Kind"
            value={kind}
            onChange={setKind}
            options={kinds.map((x) => {
              const Icon = kindIcon(x)
              return { value: x, label: docKinds[x].label, hint: about[x].sub, icon: <Icon /> }
            })}
          />
        </div>
      </div>
    </Sheet>
  )
}
