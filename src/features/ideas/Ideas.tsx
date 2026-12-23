import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Headphones, MessageSquare, Mic, Pin, Search, ThumbsUp } from 'lucide-react'
import { useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced, useLocalState } from '@/lib/hooks'
import { ago, duration } from '@/lib/dates'
import type { Idea } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Avatar, Chip, Empty, RowsSkeleton, Segmented } from '@/components/ui/bits'
import { isUrdu } from '@/components/shared/VoiceNote'
import { quick } from '@/app/quick'
import { cn } from '@/lib/cn'
import { ideaStatus } from './shared'

type Group = 'open' | 'doing' | 'done' | 'shelved' | 'all'

export default function Ideas() {
  const { can, categories, me } = useCompany()
  const [group, setGroup] = useLocalState<Group>('cos.ideas.group', 'open')
  const [params] = useSearchParams()
  const [unheard, setUnheard] = useState(params.get('unheard') === '1')
  const [cat, setCat] = useState<string | null>(null)
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 250)
  const list = useApi<Idea[]>('list_ideas', { q: q || null, category_id: cat })
  const all = list.data ?? []
  const waiting = all.filter((i) => i.unheard > 0).length
  const shown = useMemo(() => all.filter((i) => (unheard ? i.unheard > 0 : group === 'all' || ideaStatus[i.status].group === group)), [all, group, unheard])
  const count = (g: Group) => all.filter((i) => ideaStatus[i.status].group === g).length
  const cats = categories.filter((c) => c.kind === 'idea' && !c.is_archived)
  const edit = can('ideas.edit')

  return (
    <Page>
      <PageHeader title="Ideas" actions={edit && (
        <>
          <Button variant="secondary" onClick={() => quick.open({ type: 'idea' })}>Write</Button>
          <Button variant="primary" icon={<Mic className="size-4" />} onClick={() => quick.open({ type: 'idea', voice: true })}>Record</Button>
        </>
      )} />

      {waiting > 0 && !unheard && (
        <button type="button" onClick={() => setUnheard(true)}
          className="mb-5 flex w-full items-center gap-3 rounded-2xl bg-saffron-soft px-4 py-3 text-left text-saffron">
          <Headphones className="size-5 shrink-0" />
          <span className="flex-1 font-medium">{waiting === 1 ? '1 idea has a voice note you haven’t heard' : `${waiting} ideas have voice notes you haven’t heard`}</span>
          <span className="text-sm underline">Show</span>
        </button>
      )}

      <div className="mb-4 flex flex-col gap-3">
        {unheard ? (
          <div className="flex items-center justify-between">
            <p className="font-medium">Not heard yet</p>
            <Button size="sm" variant="quiet" onClick={() => setUnheard(false)}>Show all</Button>
          </div>
        ) : (
          <Segmented<Group> value={group} onChange={setGroup} options={[
            { value: 'open', label: 'Open', count: count('open') },
            { value: 'doing', label: 'In progress', count: count('doing') },
            { value: 'done', label: 'Launched', count: count('done') },
            { value: 'shelved', label: 'Parked' },
            { value: 'all', label: 'All' },
          ]} />
        )}
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search ideas and what was said in voice notes"
            className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
        </div>
        {cats.length > 0 && (
          <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
            {cats.map((c) => (
              <button key={c.id} type="button" onClick={() => setCat(cat === c.id ? null : c.id)} aria-pressed={cat === c.id}
                className={cn('flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm', cat === c.id ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>
                <span className="size-2 rounded-full" style={{ background: c.color ?? 'var(--faint)' }} />{c.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {list.isPending ? <RowsSkeleton /> : all.length === 0 && !q && !cat ? (
        <Empty icon={<Mic />} title="No ideas yet" action={edit && <Button variant="primary" icon={<Mic className="size-4" />} onClick={() => quick.open({ type: 'idea', voice: true })}>Record the first one</Button>}>
          Say it out loud while it's fresh. Your partner can listen to it, or read the written version, and reply.
        </Empty>
      ) : shown.length === 0 ? (
        <Empty title="Nothing here">{q ? 'No idea matches that search.' : 'Try another filter.'}</Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((i) => <IdeaCard key={i.id} i={i} mine={i.author_id === me.id} />)}
        </ul>
      )}
    </Page>
  )
}

function IdeaCard({ i, mine }: { i: Idea; mine: boolean }) {
  const st = ideaStatus[i.status]
  return (
    <li>
      <Link to={`/ideas/${i.id}`} className="flex h-full flex-col gap-3 rounded-2xl bg-sheet p-4 shadow-[0_1px_0_var(--rule)] transition-shadow hover:shadow-md">
        <div className="flex items-start gap-2">
          <h3 dir="auto" className={cn('flex-1 text-[17px] leading-snug font-semibold', isUrdu(i.title) && 'urdu text-lg font-normal leading-loose')}>{i.title}</h3>
          {i.pinned && <Pin className="mt-1 size-4 shrink-0 text-faint" aria-label="Pinned" />}
        </div>
        {i.summary && <p dir="auto" className={cn('line-clamp-3 text-slate', isUrdu(i.summary) && 'urdu leading-loose')}>{i.summary}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-2">
          <Chip tone={st.tone}>{st.label}</Chip>
          {i.category_name && <span className="flex items-center gap-1 text-xs text-slate"><span className="size-2 rounded-full" style={{ background: i.category_color ?? 'var(--faint)' }} />{i.category_name}</span>}
          {i.voice_count > 0 && (
            <span className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', i.unheard ? 'bg-saffron-soft text-saffron' : 'bg-sunk text-slate')}>
              <Mic className="size-3" />{i.unheard ? `${i.unheard} new` : duration(i.voice_ms)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-rule pt-3 text-xs text-slate">
          {i.author_name && <Avatar name={i.author_name} color={i.author_color} size={20} />}
          <span>{mine ? 'You' : i.author_name?.split(' ')[0]} · {ago(i.created_at)}</span>
          <span className="ml-auto flex items-center gap-3">
            {i.score !== 0 && <span className="flex items-center gap-1"><ThumbsUp className="size-3.5" />{i.score}</span>}
            {i.comment_count > 0 && <span className="flex items-center gap-1"><MessageSquare className="size-3.5" />{i.comment_count}</span>}
          </span>
        </div>
      </Link>
    </li>
  )
}
