import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ChevronDown, ChevronRight, Headphones, MessageSquare, Mic, PenLine, Pin, Search, Tags, ThumbsUp } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced, useDesktop } from '@/lib/hooks'
import { ago, duration } from '@/lib/dates'
import type { Idea } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Avatar, ChoiceList, Chip, Empty, RowsSkeleton } from '@/components/ui/bits'
import { Dot } from '@/components/ui/row'
import { Sheet } from '@/components/ui/sheet'
import { isUrdu } from '@/components/shared/VoiceNote'
import { quick } from '@/app/quick'
import { cn } from '@/lib/cn'
import { ideaGroups, ideaPageLabel, ideaStatus, rememberIdeasList, type IdeaGroup } from './shared'

type Group = IdeaGroup | 'all'
const groups: Group[] = [...ideaGroups, 'all']

const empties: Record<Group | 'unheard', { title: string; text: string }> = {
  open: { title: 'No open ideas', text: 'New ideas, and ideas you’re still talking through, show here.' },
  doing: { title: 'Nothing in progress', text: 'Ideas you’ve planned or started building show here.' },
  done: { title: 'Nothing launched yet', text: 'When an idea goes live, set its status to Launched and it shows here.' },
  shelved: { title: 'Nothing parked', text: 'Ideas you park for later, or drop, show here. They can be opened again any time.' },
  all: { title: 'No ideas here', text: 'Try another category or search.' },
  unheard: { title: 'All caught up', text: 'You’ve heard every voice note. New ones from your partners show here.' },
}

/** The ideas list. Which ideas it shows comes from the address (?group, ?unheard=1, ?cat), set by the menu. */
export default function Ideas() {
  const { can, categories, me } = useCompany()
  const desktop = useDesktop()
  const loc = useLocation()
  const [params, setParams] = useSearchParams()
  const unheard = params.get('unheard') === '1'
  const g = params.get('group') as Group | null
  const group: Group = g && groups.includes(g) ? g : 'open'
  const cats = categories.filter((c) => c.kind === 'idea' && !c.is_archived)
  const cat = cats.find((c) => c.id === params.get('cat')) ?? null
  const [text, setText] = useState('')
  const [catOpen, setCatOpen] = useState(false)
  const q = useDebounced(text.trim(), 250)
  // the category is picked here, so every category's count can show in its list
  const list = useApi<Idea[]>('list_ideas', { q: q || null })
  const all = useMemo(() => list.data ?? [], [list.data])
  const base = useMemo(() => all.filter((i) => (unheard ? i.unheard > 0 : group === 'all' || ideaStatus[i.status].group === group)), [all, group, unheard])
  const shown = useMemo(() => (cat ? base.filter((i) => i.category_id === cat.id) : base), [base, cat])
  const waiting = all.filter((i) => i.unheard > 0 && (!cat || i.category_id === cat.id)).length
  const edit = can('ideas.edit')
  const title = ideaPageLabel(unheard ? 'unheard' : group)

  // so the back arrow on an idea comes back to this same list
  useEffect(() => rememberIdeasList(loc.pathname + loc.search), [loc.pathname, loc.search])

  const write = () => quick.open({ type: 'idea' })
  const record = () => quick.open({ type: 'idea', voice: true })

  function linkTo(patch: Record<string, string | null>) {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) p.delete(k)
      else p.set(k, v)
    }
    const s = p.toString()
    return s ? `/ideas?${s}` : '/ideas'
  }
  function pickCat(id: string) {
    setCatOpen(false)
    const p = new URLSearchParams(params)
    if (id === 'all') p.delete('cat')
    else p.set('cat', id)
    setParams(p, { replace: true })
  }

  const actions = edit && (desktop ? (
    <>
      <Button icon={<PenLine className="size-4" />} onClick={write} data-help="ideas.write">Write idea</Button>
      <Button variant="primary" icon={<Mic className="size-4" />} onClick={record} data-help="ideas.record">Record idea</Button>
    </>
  ) : (
    <>
      <IconButton label="Write idea" onClick={write} data-help="ideas.write"><PenLine className="size-5" /></IconButton>
      <IconButton label="Record idea" onClick={record} data-help="ideas.record" className="text-khata hover:text-khata"><Mic className="size-5" /></IconButton>
    </>
  ))

  const empty = empties[unheard ? 'unheard' : group]

  return (
    <Page>
      <PageHeader title={title} actions={actions} />

      {waiting > 0 && !unheard && (
        <Link to={linkTo({ unheard: '1', group: null })} data-help="ideas.unheard"
          className="mb-4 flex items-center gap-3 rounded-2xl bg-saffron-soft px-4 py-3 text-saffron transition-opacity active:opacity-80">
          <Headphones className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 font-medium">{waiting === 1 ? '1 idea has a voice note you haven’t heard' : `${waiting} ideas have voice notes you haven’t heard`}</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden />
        </Link>
      )}

      <div className="mb-4 flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search ideas and what was said in voice notes" aria-label="Search ideas"
            className="h-11 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
        </div>
        {cats.length > 0 && (
          <button type="button" onClick={() => setCatOpen(true)} data-help="ideas.category"
            className="flex h-11 w-full items-center gap-3 rounded-lg border border-rule-strong bg-sheet px-3 text-left transition-colors hover:bg-sunk/60">
            <Tags className="size-4 shrink-0 text-faint" aria-hidden />
            <span className="text-slate">Category</span>
            <span className="ml-auto flex min-w-0 items-center gap-2 font-medium">
              {cat ? <><Dot color={cat.color} /><span className="truncate">{cat.name}</span></> : 'All'}
            </span>
            <ChevronDown className="size-4 shrink-0 text-faint" aria-hidden />
          </button>
        )}
      </div>

      {list.isPending ? <RowsSkeleton /> : all.length === 0 && !q ? (
        <Empty icon={<Mic />} title="No ideas yet" action={edit && <Button variant="primary" icon={<Mic className="size-4" />} onClick={record}>Record the first one</Button>}>
          Say it out loud while it’s fresh. Your partner can listen to it, or read the written version, and reply.
        </Empty>
      ) : shown.length === 0 ? (
        <Empty title={q ? 'No matches' : empty.title}
          action={cat && !q ? <Button size="sm" onClick={() => pickCat('all')}>Show all categories</Button> : undefined}>
          {q ? 'No idea matches that search.' : cat ? `Nothing in ${cat.name} here.` : empty.text}
        </Empty>
      ) : (
        <ul className="ledger overflow-hidden rounded-2xl bg-sheet">
          {shown.map((i) => <IdeaRow key={i.id} i={i} mine={i.author_id === me.id} />)}
        </ul>
      )}

      <Sheet open={catOpen} onOpenChange={setCatOpen} title="Category" description="Show only the ideas in one category.">
        <ChoiceList<string>
          label="Category"
          value={cat?.id ?? 'all'}
          onChange={pickCat}
          options={[
            { value: 'all', label: 'All categories', count: base.length },
            ...cats.map((c) => ({
              value: c.id,
              label: c.name,
              icon: <span className="flex size-[18px] items-center justify-center"><Dot color={c.color} className="size-2.5" /></span>,
              count: base.filter((i) => i.category_id === c.id).length,
            })),
          ]}
        />
      </Sheet>
    </Page>
  )
}

function IdeaRow({ i, mine }: { i: Idea; mine: boolean }) {
  const st = ideaStatus[i.status]
  return (
    <li>
      <Link to={`/ideas/${i.id}`} className="flex gap-3 px-4 py-3.5 transition-colors hover:bg-sunk/60 active:bg-sunk">
        <Avatar name={i.author_name} color={i.author_color} size={36} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <h3 dir="auto" className={cn('min-w-0 flex-1 leading-snug font-semibold break-words', isUrdu(i.title) && 'urdu text-lg font-normal leading-loose')}>{i.title}</h3>
            {i.pinned && <Pin className="mt-0.5 size-4 shrink-0 text-faint" aria-label="Pinned" />}
          </div>
          {i.summary && <p dir="auto" className={cn('mt-0.5 line-clamp-2 text-sm text-slate', isUrdu(i.summary) && 'urdu text-base leading-loose')}>{i.summary}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate">
            <Chip tone={st.tone}>{st.label}</Chip>
            {i.voice_count > 0 && (
              <span className={cn('inline-flex h-6 items-center gap-1 rounded-full px-2 font-medium', i.unheard ? 'bg-saffron-soft text-saffron' : 'bg-sunk')}>
                <Mic className="size-3" aria-hidden />{i.unheard ? `${i.unheard} new` : duration(i.voice_ms)}
              </span>
            )}
            {i.category_name && <span className="inline-flex items-center gap-1.5"><Dot color={i.category_color} />{i.category_name}</span>}
            <span>{mine ? 'You' : i.author_name?.split(' ')[0] ?? 'Someone'} · {ago(i.created_at)}</span>
            {i.score !== 0 && <span className="inline-flex items-center gap-1" aria-label={`Votes ${i.score}`}><ThumbsUp className="size-3" aria-hidden />{i.score}</span>}
            {i.comment_count > 0 && <span className="inline-flex items-center gap-1" aria-label={`${i.comment_count} replies`}><MessageSquare className="size-3" aria-hidden />{i.comment_count}</span>}
          </div>
        </div>
      </Link>
    </li>
  )
}
