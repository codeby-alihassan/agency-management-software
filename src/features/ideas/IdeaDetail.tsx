import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { FileText, FolderKanban, Mic, Pencil, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { call, useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { uploadFile } from '@/lib/files'
import { money } from '@/lib/money'
import { ago, dayLong } from '@/lib/dates'
import type { Idea, IdeaStatus } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { Avatar, Chip, Empty, Panel, Section, Skeleton } from '@/components/ui/bits'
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
import { ideaStatus, ideaStatusOrder, ideaTypes } from './shared'

export default function IdeaDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { can, me, backend, company } = useCompany()
  const confirm = useConfirm()
  const q = useApi<Idea>('get_idea', { id })
  const save = useAction<Idea>('save_idea', { silent: false })
  const vote = useAction<Idea>('vote_idea')
  const del = useAction('delete_record', { success: 'Idea moved to trash', onSuccess: () => nav('/ideas') })
  const convert = useAction<{ link: string; type: string }>('convert_idea', {
    success: (r) => (r.type === 'projects' ? 'Project created' : r.type === 'tasks' ? 'Task added' : 'Plan started'),
    onSuccess: (r) => r.type !== 'tasks' && nav(r.link),
  })
  const [recFor, setRecFor] = useState<'note' | 'reply' | null>(null)
  const i = q.data
  if (q.error) return <Page width="narrow"><Empty title="This idea couldn't be opened">{q.error.message}</Empty></Page>
  if (!i) return <Page width="narrow"><Skeleton className="h-96" /></Page>
  const edit = can('ideas.edit')
  const replyIds = new Set((i.comments ?? []).map((c) => c.voice_file_id).filter(Boolean))
  const voices = (i.files ?? []).filter((f) => f.kind === 'voice' && !replyIds.has(f.id))
  const setField = (patch: Partial<Idea>) => save.mutate({ id: i.id, version: i.version, ...patch })

  async function saveRecording(r: Recording) {
    const target = recFor
    setRecFor(null)
    const t = toast.loading('Saving voice note…')
    try {
      const file = await uploadFile(backend, company.id, 'ideas', i!.id, r.blob, {
        kind: 'voice', duration_ms: r.duration_ms, waveform: r.waveform, transcript: r.transcript || undefined, transcript_lang: r.lang,
        transcript_status: r.transcript ? 'done' : backend.ai ? 'pending' : 'none',
        silent: target === 'reply', // the comment sends its own notice
      })
      if (target === 'reply') await call('add_comment', { entity_type: 'ideas', entity_id: i!.id, voice_file_id: file.id, body: null })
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

  return (
    <Page>
      <PageHeader
        back="/ideas"
        title={<span dir="auto" className={cn('block', isUrdu(i.title) && 'urdu font-normal')}>{i.title}</span>}
        sub={<span className="flex items-center gap-2">{i.author_name && <Avatar name={i.author_name} color={i.author_color} size={20} />}{i.author_id === me.id ? 'You' : i.author_name}, {ago(i.created_at)}</span>}
        actions={edit && (
          <>
            <IconButton label="Edit idea" onClick={() => quick.open({ type: 'idea', edit: i })}><Pencil className="size-4" /></IconButton>
            <Menu items={[
              { label: i.pinned ? 'Unpin' : 'Pin to top', onSelect: () => setField({ pinned: !i.pinned }) },
              { label: 'Turn into a project', icon: <FolderKanban className="size-4" />, hidden: !can('projects.edit') || !!i.converted_project_id, onSelect: async () => { if (await confirm({ title: 'Turn this idea into a project?', body: 'A planned project is created with this idea’s description. The idea stays here, linked to it.', confirm: 'Create project' })) convert.mutate({ id: i.id, to: 'project' }) } },
              { label: 'Write a plan for it', icon: <FileText className="size-4" />, hidden: !can('plan.edit'), onSelect: () => convert.mutate({ id: i.id, to: 'doc' }) },
              { label: 'Delete idea', danger: true, onSelect: async () => { if (await confirm({ title: 'Delete this idea?', body: 'It goes to the trash for 30 days, with its voice notes.', confirm: 'Delete', danger: true })) del.mutate({ type: 'ideas', id: i.id }) } },
            ]} />
          </>
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          {edit ? (
            <select aria-label="Status" value={i.status} onChange={(e) => setField({ status: e.target.value as IdeaStatus })}
              className="h-8 rounded-full border border-rule-strong bg-sheet px-3 text-sm font-medium">
              {ideaStatusOrder.map((s) => <option key={s} value={s}>{ideaStatus[s].label}</option>)}
            </select>
          ) : <Chip tone={ideaStatus[i.status].tone}>{ideaStatus[i.status].label}</Chip>}
          <Chip>{ideaTypes[i.type]}</Chip>
          {i.category_name && <Chip><span className="size-2 rounded-full" style={{ background: i.category_color ?? 'var(--faint)' }} />{i.category_name}</Chip>}
          {i.project_name && <Link to={`/projects/${i.converted_project_id}`}><Chip tone="info"><FolderKanban className="size-3.5" />{i.project_name}</Chip></Link>}
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-6">
          {(voices.length > 0 || edit) && (
            <Section title="Voice notes" action={edit && <Button size="sm" variant="quiet" icon={<Mic className="size-4" />} onClick={() => setRecFor('note')}>Add</Button>}>
              {voices.length === 0 ? <p className="text-slate">No voice notes. Add one to explain it in your own words.</p> : (
                <div className="flex flex-col gap-3">{voices.map((f) => <VoiceNote key={f.id} file={f} showAuthor />)}</div>
              )}
            </Section>
          )}
          {(i.summary || i.body) && (
            <Section title="The idea">
              {i.summary && <p dir="auto" className={cn('text-lg whitespace-pre-wrap', isUrdu(i.summary) && 'urdu leading-loose')}>{i.summary}</p>}
              {i.body && <p dir="auto" className={cn('mt-3 whitespace-pre-wrap text-slate', isUrdu(i.body) && 'urdu leading-loose')}>{i.body}</p>}
            </Section>
          )}
          <Section title="Discussion" sub="Reply in writing or with your voice.">
            <Comments entityType="ideas" entityId={i.id} placeholder="What do you think?"
              extra={<IconButton label="Reply with a voice note" onClick={() => setRecFor('reply')} className="size-11 bg-sunk"><Mic className="size-4" /></IconButton>} />
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          <Votes i={i} onVote={(v) => vote.mutate({ id: i.id, value: v })} />
          <Score i={i} canEdit={edit} onSave={setField} />
          <Section title="Next steps">
            <Panel className="ledger overflow-hidden">
              {can('plan.edit') && <QuickTask preset={{ idea_id: i.id }} placeholder="Add a task for this idea" />}
              {(i.tasks ?? []).map((t) => <TaskRow key={t.id} t={t} showProject={false} />)}
              {(i.docs ?? []).map((d) => (
                <Link key={d.id} to={`/plan/docs/${d.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunk/60"><FileText className="size-4 text-faint" /><span className="font-medium">{d.title}</span></Link>
              ))}
            </Panel>
          </Section>
          <Attachments entityType="ideas" entityId={i.id} canEdit={edit} title="Files and screenshots" />
          <p className="text-xs text-faint">Idea #{i.number} · added {dayLong(i.created_at)}</p>
        </div>
      </div>

      <Sheet open={!!recFor} onOpenChange={(v) => !v && setRecFor(null)} title={recFor === 'reply' ? 'Reply with your voice' : 'Add a voice note'}>
        {recFor && <RecorderPanel autoStart onDone={saveRecording} />}
      </Sheet>
    </Page>
  )
}

function Votes({ i, onVote }: { i: Idea; onVote: (v: number) => void }) {
  const others = (i.votes ?? []).filter((v) => v.value !== 0)
  return (
    <Panel className="p-5">
      <h3 className="font-semibold">Should we do it?</h3>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onVote(i.my_vote === 1 ? 0 : 1)} aria-pressed={i.my_vote === 1}
          className={cn('flex h-11 items-center justify-center gap-2 rounded-xl font-medium transition-colors', i.my_vote === 1 ? 'bg-rupee text-white' : 'bg-sunk text-slate hover:text-ink')}>
          <ThumbsUp className="size-4" /> Yes
        </button>
        <button type="button" onClick={() => onVote(i.my_vote === -1 ? 0 : -1)} aria-pressed={i.my_vote === -1}
          className={cn('flex h-11 items-center justify-center gap-2 rounded-xl font-medium transition-colors', i.my_vote === -1 ? 'bg-khata text-white' : 'bg-sunk text-slate hover:text-ink')}>
          <ThumbsDown className="size-4" /> Not now
        </button>
      </div>
      {others.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {others.map((v) => <li key={v.member_id} className="flex justify-between"><span>{v.name}</span><span className={v.value > 0 ? 'text-rupee' : 'text-khata'}>{v.value > 0 ? 'Yes' : 'Not now'}</span></li>)}
        </ul>
      )}
    </Panel>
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
  return (
    <Panel className="p-5">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">Score</h3>
        {i.ice != null && <span className="num text-sm text-slate">ICE {i.ice} / 100</span>}
      </div>
      <div className="mt-3 flex flex-col gap-4">
        {scales.map((s) => (
          <div key={s.key}>
            <div className="flex justify-between text-sm"><span className="font-medium">{s.label}</span><span className="num text-slate">{i[s.key] ?? '–'} / 10</span></div>
            {canEdit ? (
              <div className="mt-1.5 grid grid-cols-10 gap-1" role="radiogroup" aria-label={s.label}>
                {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={i[s.key] === n} aria-label={`${n}`}
                    onClick={() => onSave({ [s.key]: i[s.key] === n ? null : n } as Partial<Idea>)}
                    className={cn('h-7 rounded-md transition-colors', (i[s.key] ?? 0) >= n ? 'bg-indigo' : 'bg-sunk hover:bg-rule-strong')} />
                ))}
              </div>
            ) : null}
            <p className="mt-1 text-xs text-faint">{s.hint}</p>
          </div>
        ))}
        {can('finance.view') && (canEdit ? (
          <div onBlur={() => { if (rev !== i.potential_revenue) onSave({ potential_revenue: rev }) }}>
            <AmountInput size="md" label="Could earn (a year)" value={rev} onChange={setRev} hint="A rough guess is fine" />
          </div>
        ) : i.potential_revenue ? <p className="text-sm">Could earn about <span className="num font-medium">{money(i.potential_revenue)}</span> a year</p> : null)}
      </div>
    </Panel>
  )
}
