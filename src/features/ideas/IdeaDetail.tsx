import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ChevronDown, ChevronRight, FileText, FolderKanban, Mic, Pencil, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { call, useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDesktop } from '@/lib/hooks'
import { uploadFile } from '@/lib/files'
import { money } from '@/lib/money'
import { ago, dayLong } from '@/lib/dates'
import type { Idea, IdeaStatus } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Avatar, ChoiceList, Chip, Empty, Panel, Progress, Section, Skeleton } from '@/components/ui/bits'
import { Dot } from '@/components/ui/row'
import { Menu } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { useConfirm } from '@/components/ui/confirm'
import { AmountInput } from '@/components/ui/amount-input'
import { Attachments } from '@/components/shared/Attachments'
import { Comments } from '@/components/shared/Comments'
import { VoiceNote, isUrdu } from '@/components/shared/VoiceNote'
import { RecorderPanel, type Recording } from '@/components/shared/VoiceRecorder'
import { QuickTask, TaskRow } from '@/features/plan/TaskRow'
import { quick } from '@/app/quick'
import { cn } from '@/lib/cn'
import { ideaGroups, ideaPageLabel, ideaStatus, ideaStatusOrder, ideaTypes, ideasListPath } from './shared'

export default function IdeaDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const desktop = useDesktop()
  const { can, me, backend, company } = useCompany()
  const confirm = useConfirm()
  // back goes to the list this idea was opened from (Open ideas, Parked, a category…)
  const [back] = useState(ideasListPath)
  const q = useApi<Idea>('get_idea', { id })
  const save = useAction<Idea>('save_idea')
  const vote = useAction<Idea>('vote_idea')
  const del = useAction('delete_record', { success: 'Idea moved to trash', onSuccess: () => nav(back) })
  const convert = useAction<{ link: string; type: string }>('convert_idea', {
    success: (r) => (r.type === 'projects' ? 'Project created' : r.type === 'tasks' ? 'Task added' : 'Plan started'),
    onSuccess: (r) => r.type !== 'tasks' && nav(r.link),
  })
  const [recFor, setRecFor] = useState<'note' | 'reply' | null>(null)
  const [statusOpen, setStatusOpen] = useState(false)
  // your vote shows straight away, before the server answers
  const [myVote, setMyVote] = useState<number | null | undefined>(undefined)
  const voteSeq = useRef(0)
  // Changes are saved one after another, each with the version the one before it got back, so
  // quick changes (status, then a score) don't trip over each other.
  const ver = useRef({ id: '', v: 0 })
  const queue = useRef<Promise<void>>(Promise.resolve())
  const i = q.data
  useEffect(() => {
    if (i && (ver.current.id !== i.id || i.version > ver.current.v)) ver.current = { id: i.id, v: i.version }
  }, [i])

  if (q.error) return (
    <Page width="narrow">
      <PageHeader back={back} title="Idea" />
      <Empty title="This idea couldn't be opened">{q.error.message}</Empty>
    </Page>
  )
  if (!i) return (
    <Page width="narrow">
      <PageHeader back={back} title="Idea" />
      <Skeleton className="h-96" />
    </Page>
  )

  const idea = i
  const edit = can('ideas.edit')
  const planEdit = can('plan.edit')
  const replyIds = new Set((idea.comments ?? []).map((c) => c.voice_file_id).filter(Boolean))
  const voices = (idea.files ?? []).filter((f) => f.kind === 'voice' && !replyIds.has(f.id))
  const tasks = idea.tasks ?? []
  const docs = idea.docs ?? []
  const st = ideaStatus[idea.status]
  const mine = myVote !== undefined ? myVote : idea.my_vote

  const merge = (patch: Partial<Idea>) => qc.setQueryData<Idea>(['get_idea', { id }], (old) => (old ? { ...old, ...patch } : old))

  function setField(patch: Partial<Idea>) {
    const iid = idea.id
    merge(patch)
    queue.current = queue.current.then(async () => {
      try {
        const r = await save.mutateAsync({ id: iid, version: ver.current.v, ...patch })
        ver.current = { id: iid, v: Math.max(ver.current.v, r.version) }
        merge(r)
      } catch {
        // the error is already on screen; show what is really saved
        qc.invalidateQueries({ queryKey: ['get_idea', { id }] })
      }
    })
  }

  function castVote(value: number) {
    const n = ++voteSeq.current
    setMyVote(value)
    vote.mutate({ id: idea.id, value }, {
      onSuccess: (r) => { if (n === voteSeq.current) merge(r) },
      onSettled: () => { if (n === voteSeq.current) setMyVote(undefined) },
    })
  }

  async function saveRecording(r: Recording) {
    const target = recFor
    setRecFor(null)
    const t = toast.loading('Saving voice note…')
    try {
      const file = await uploadFile(backend, company.id, 'ideas', idea.id, r.blob, {
        kind: 'voice', duration_ms: r.duration_ms, waveform: r.waveform, transcript: r.transcript || undefined, transcript_lang: r.lang,
        transcript_status: r.transcript ? 'done' : backend.ai ? 'pending' : 'none',
        silent: target === 'reply', // the comment sends its own notice
      })
      if (target === 'reply') await call('add_comment', { entity_type: 'ideas', entity_id: idea.id, voice_file_id: file.id, body: null })
      if (!r.transcript && backend.ai) {
        backend.ai.transcribe(file.path, r.lang.split('-')[0])
          .then((x) => call('update_file', { id: file.id, transcript: x.text, transcript_lang: x.lang ?? r.lang }))
          .catch(() => call('update_file', { id: file.id, transcript_status: 'failed' }))
          .finally(() => qc.invalidateQueries())
      }
      toast.success(target === 'reply' ? 'Reply sent' : 'Voice note added', { id: t })
      qc.invalidateQueries()
    } catch (e) {
      toast.error((e as Error).message, { id: t })
    }
  }

  const byline = (
    <span className="flex items-center gap-2">
      {idea.author_name && <Avatar name={idea.author_name} color={idea.author_color} size={20} />}
      {idea.author_id === me.id ? 'You' : idea.author_name ?? 'Someone'}, {ago(idea.created_at)}
    </span>
  )

  return (
    <Page>
      <PageHeader
        back={back}
        // on a phone the bar is short, so the full title sits under it
        title={desktop ? <span dir="auto" className={cn('block', isUrdu(idea.title) && 'urdu font-normal')}>{idea.title}</span> : idea.number ? `Idea #${idea.number}` : 'Idea'}
        sub={desktop ? byline : undefined}
        actions={edit && (
          <>
            <IconButton label="Edit idea" onClick={() => quick.open({ type: 'idea', edit: idea })} data-help="ideas.edit"><Pencil className="size-[18px]" /></IconButton>
            <Menu items={[
              { label: idea.pinned ? 'Unpin' : 'Pin to top', onSelect: () => setField({ pinned: !idea.pinned }) },
              { label: 'Turn into a project', icon: <FolderKanban className="size-4" />, hidden: !can('projects.edit') || !!idea.converted_project_id, onSelect: async () => { if (await confirm({ title: 'Turn this idea into a project?', body: 'A planned project is created with this idea’s description. The idea stays here, linked to it.', confirm: 'Create project' })) convert.mutate({ id: idea.id, to: 'project' }) } },
              { label: 'Write a plan for it', icon: <FileText className="size-4" />, hidden: !planEdit, onSelect: () => convert.mutate({ id: idea.id, to: 'doc' }) },
              { label: 'Delete idea', danger: true, onSelect: async () => { if (await confirm({ title: 'Delete this idea?', body: 'It goes to the trash for 30 days, with its voice notes.', confirm: 'Delete', danger: true })) del.mutate({ type: 'ideas', id: idea.id }) } },
            ]} />
          </>
        )}
      />

      {!desktop && (
        <div className="mb-5 px-1">
          <h2 dir="auto" className={cn('text-2xl leading-tight font-semibold tracking-tight text-balance break-words', isUrdu(idea.title) && 'urdu font-normal leading-loose')}>{idea.title}</h2>
          <div className="mt-2 text-sm text-slate">{byline}</div>
        </div>
      )}

      <div className="flex flex-col gap-7">
        <Panel className="ledger overflow-hidden">
          <Fact label="Status" onClick={edit ? () => setStatusOpen(true) : undefined} help={edit ? 'ideas.status' : undefined}>
            <Chip tone={st.tone}>{st.label}</Chip>
          </Fact>
          <Fact label="Kind">{ideaTypes[idea.type]}</Fact>
          {idea.category_name && <Fact label="Category"><Dot color={idea.category_color} /><span className="truncate">{idea.category_name}</span></Fact>}
          {idea.project_name && idea.converted_project_id && (
            <Fact label="Project" to={`/projects/${idea.converted_project_id}`}>
              <FolderKanban className="size-4 shrink-0 text-faint" aria-hidden /><span className="truncate font-medium">{idea.project_name}</span>
            </Fact>
          )}
        </Panel>

        {(voices.length > 0 || edit) && (
          <Section title="Voice notes" action={edit && <Button size="sm" variant="quiet" icon={<Mic className="size-4" />} onClick={() => setRecFor('note')} data-help="ideas.voice.add">Add voice note</Button>}>
            {voices.length === 0 ? <p className="px-1 text-slate">No voice notes yet. Add one to explain it in your own words.</p> : (
              <div className="flex flex-col gap-3">{voices.map((f) => <VoiceNote key={f.id} file={f} showAuthor />)}</div>
            )}
          </Section>
        )}

        {(idea.summary || idea.body) && (
          <Section title="The idea">
            <Panel className="p-4">
              {idea.summary && <p dir="auto" className={cn('text-[17px] leading-relaxed whitespace-pre-wrap', isUrdu(idea.summary) && 'urdu text-lg leading-loose')}>{idea.summary}</p>}
              {idea.body && <p dir="auto" className={cn('whitespace-pre-wrap text-slate', idea.summary && 'mt-3', isUrdu(idea.body) && 'urdu leading-loose')}>{idea.body}</p>}
            </Panel>
          </Section>
        )}

        <Votes i={idea} mine={mine} meId={me.id} onVote={castVote} />

        <Section title="Discussion" sub="Reply in writing or with your voice.">
          <Comments entityType="ideas" entityId={idea.id} placeholder="What do you think?"
            extra={<IconButton label="Reply with a voice note" onClick={() => setRecFor('reply')} data-help="ideas.reply.voice" className="size-11 bg-sunk"><Mic className="size-4" /></IconButton>} />
        </Section>

        <Score i={idea} canEdit={edit} onSave={setField} />

        {(planEdit || tasks.length > 0 || docs.length > 0) && (
          <Section title="Next steps">
            <Panel className="ledger overflow-hidden">
              {planEdit && <QuickTask preset={{ idea_id: idea.id }} placeholder="Add a task for this idea" />}
              {tasks.map((t) => <TaskRow key={t.id} t={t} showProject={false} />)}
              {docs.map((d) => (
                <Link key={d.id} to={`/plan/docs/${d.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sunk/60 active:bg-sunk">
                  <FileText className="size-4 shrink-0 text-faint" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{d.title}</span>
                  <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
                </Link>
              ))}
            </Panel>
          </Section>
        )}

        <Attachments entityType="ideas" entityId={idea.id} canEdit={edit} title="Files and screenshots" />
        <p className="px-1 text-xs text-faint">{idea.number ? `Idea #${idea.number} · added` : 'Added'} {dayLong(idea.created_at)}</p>
      </div>

      <Sheet open={statusOpen} onOpenChange={setStatusOpen} title="Change status" description="Where this idea is now. It moves to the matching list in the menu.">
        <div className="flex flex-col gap-5">
          {ideaGroups.map((g) => (
            <div key={g} className="flex flex-col gap-2">
              <p className="px-1 text-sm font-medium text-slate">{ideaPageLabel(g)}</p>
              <ChoiceList<IdeaStatus>
                label={ideaPageLabel(g)}
                value={idea.status}
                onChange={(s) => {
                  setStatusOpen(false)
                  if (s !== idea.status) setField({ status: s })
                }}
                options={ideaStatusOrder.filter((s) => ideaStatus[s].group === g).map((s) => ({ value: s, label: ideaStatus[s].label, hint: ideaStatus[s].hint }))}
              />
            </div>
          ))}
        </div>
      </Sheet>

      <Sheet open={!!recFor} onOpenChange={(v) => !v && setRecFor(null)} title={recFor === 'reply' ? 'Reply with your voice' : 'Add a voice note'}>
        {recFor && <RecorderPanel autoStart onDone={saveRecording} />}
      </Sheet>
    </Page>
  )
}

/** One line of the idea's details: a label on the left, its value on the right. */
function Fact({ label, children, onClick, to, help }: { label: string; children: ReactNode; onClick?: () => void; to?: string; help?: string }) {
  const inner = (
    <>
      <span className="shrink-0 text-slate">{label}</span>
      <span className="ml-auto flex min-w-0 items-center justify-end gap-2 text-right">{children}</span>
      {(onClick || to) && <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />}
    </>
  )
  const cls = 'flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left'
  const live = 'transition-colors hover:bg-sunk/60 active:bg-sunk'
  if (to) return <Link to={to} data-help={help} className={cn(cls, live)}>{inner}</Link>
  if (onClick) return <button type="button" onClick={onClick} data-help={help} className={cn(cls, live)}>{inner}</button>
  return <div className={cls}>{inner}</div>
}

function Votes({ i, mine, meId, onVote }: { i: Idea; mine: number | null; meId: string; onVote: (v: number) => void }) {
  const others = (i.votes ?? []).filter((v) => v.member_id !== meId && v.value !== 0)
  const who = (sign: 1 | -1) => [...(mine === sign ? ['You'] : []), ...others.filter((v) => Math.sign(v.value) === sign).map((v) => v.name.split(' ')[0])]
  const yes = who(1)
  const no = who(-1)
  const value = mine === 1 ? 'yes' : mine === -1 ? 'no' : 'none'
  return (
    <Section title="Should we do it?" sub={mine ? 'Tap your answer again to take it back.' : 'Your partners see your answer.'}>
      <ChoiceList<'yes' | 'no' | 'none'>
        label="Should we do it?"
        value={value}
        onChange={(c) => onVote(c === value ? 0 : c === 'yes' ? 1 : -1)}
        options={[
          { value: 'yes', label: 'Yes', icon: <ThumbsUp />, hint: yes.length ? yes.join(', ') : undefined, count: yes.length, help: 'ideas.vote.yes' },
          { value: 'no', label: 'Not now', icon: <ThumbsDown />, hint: no.length ? no.join(', ') : undefined, count: no.length, help: 'ideas.vote.no' },
        ]}
      />
    </Section>
  )
}

const scales = [
  { key: 'impact', label: 'Impact', hint: 'How much it would move the business' },
  { key: 'confidence', label: 'Confidence', hint: 'How sure we are it will work' },
  { key: 'ease', label: 'Ease', hint: 'How easy it is to build and sell' },
] as const

function Score({ i, canEdit, onSave }: { i: Idea; canEdit: boolean; onSave: (p: Partial<Idea>) => void }) {
  const { can } = useCompany()
  const [rev, setRev] = useState<number | null>(i.potential_revenue)
  useEffect(() => setRev(i.potential_revenue), [i.potential_revenue])
  return (
    <Section
      title={<span data-help="ideas.score">Score</span>}
      sub={canEdit ? 'Give it 1 to 10 on each. Tap a line to change it.' : undefined}
      action={i.ice != null ? <span className="num text-sm text-slate">ICE {i.ice} / 100</span> : undefined}
    >
      <Panel className="ledger overflow-hidden">
        {scales.map((s) => (
          <ScaleRow key={s.key} label={s.label} hint={s.hint} value={i[s.key]} canEdit={canEdit}
            onChange={(v) => onSave({ [s.key]: v } as Partial<Idea>)} />
        ))}
        {can('finance.view') && (canEdit ? (
          <div className="px-4 py-3" onBlur={() => { if (rev !== i.potential_revenue) onSave({ potential_revenue: rev }) }}>
            <AmountInput size="md" label="Could earn (a year)" value={rev} onChange={setRev} hint="A rough guess is fine" />
          </div>
        ) : i.potential_revenue ? (
          <div className="flex items-baseline justify-between gap-3 px-4 py-3">
            <span className="text-slate">Could earn (a year)</span>
            <span className="num font-medium">{money(i.potential_revenue)}</span>
          </div>
        ) : null)}
      </Panel>
    </Section>
  )
}

/** One 1-to-10 scale. Tapping the line opens the phone's own picker, a plain vertical list. */
function ScaleRow({ label, hint, value, canEdit, onChange }: { label: string; hint: string; value: number | null; canEdit: boolean; onChange: (v: number | null) => void }) {
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{label}</span>
        <span className="flex items-center gap-1.5">
          <span className={cn('num text-sm', value ? 'font-medium text-ink' : 'text-faint')}>{value ? `${value} / 10` : 'Not scored'}</span>
          {canEdit && <ChevronDown className="size-4 text-faint" aria-hidden />}
        </span>
      </div>
      <Progress value={(value ?? 0) * 10} tone="info" height={4} className="mt-2" />
      <p className="mt-1.5 text-xs text-faint">{hint}</p>
    </>
  )
  if (!canEdit) return <div className="px-4 py-3">{body}</div>
  return (
    <div className="relative px-4 py-3 transition-colors focus-within:bg-sunk/60 hover:bg-sunk/60">
      {body}
      <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        className="absolute inset-0 size-full cursor-pointer opacity-0">
        <option value="">Not scored</option>
        {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => (
          <option key={n} value={n}>{n === 1 ? '1 (lowest)' : n === 10 ? '10 (highest)' : n}</option>
        ))}
      </select>
    </div>
  )
}
