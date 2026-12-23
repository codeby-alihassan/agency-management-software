import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Gavel, MapPin, Mic, Pencil, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { call, useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { uploadFile } from '@/lib/files'
import { day } from '@/lib/dates'
import type { Meeting } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button, IconButton } from '@/components/ui/button'
import { AvatarStack, Chip, Empty, Panel, Section, Skeleton } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { useConfirm } from '@/components/ui/confirm'
import { Attachments } from '@/components/shared/Attachments'
import { Comments } from '@/components/shared/Comments'
import { VoiceNote } from '@/components/shared/VoiceNote'
import { RecorderPanel, type Recording } from '@/components/shared/VoiceRecorder'
import { quick } from '@/app/quick'
import { QuickTask, TaskRow } from './TaskRow'
import { meetingWhen } from './Meetings'

export default function MeetingDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { can, backend, company } = useCompany()
  const confirm = useConfirm()
  const q = useApi<Meeting>('get_meeting', { id })
  const del = useAction('delete_record', { success: 'Meeting deleted', onSuccess: () => nav('/plan/meetings') })
  const [recording, setRecording] = useState(false)
  const m = q.data
  if (q.error) return <Page width="narrow"><Empty title="This meeting couldn't be opened">{q.error.message}</Empty></Page>
  if (!m) return <Page width="narrow"><Skeleton className="h-96" /></Page>
  const edit = can('plan.edit')
  const voices = (m.files ?? []).filter((f) => f.kind === 'voice')

  async function saveRecording(r: Recording) {
    setRecording(false)
    const t = toast.loading('Saving recording…')
    try {
      const file = await uploadFile(backend, company.id, 'meetings', m!.id, r.blob, {
        kind: 'voice', duration_ms: r.duration_ms, waveform: r.waveform, transcript: r.transcript || undefined, transcript_lang: r.lang,
        transcript_status: r.transcript ? 'done' : backend.ai ? 'pending' : 'none',
      })
      if (!r.transcript && backend.ai) {
        backend.ai.transcribe(file.path, r.lang.split('-')[0])
          .then((x) => call('update_file', { id: file.id, transcript: x.text, transcript_lang: x.lang ?? r.lang }))
          .catch(() => call('update_file', { id: file.id, transcript_status: 'failed' }))
          .finally(() => qc.invalidateQueries())
      }
      toast.success('Recording saved', { id: t })
      qc.invalidateQueries()
    } catch (e) {
      toast.error((e as Error).message, { id: t })
    }
  }

  return (
    <Page>
      <PageHeader back="/plan/meetings" title={m.title}
        sub={<span className="flex flex-wrap items-center gap-x-3">{meetingWhen(m.starts_at)}{m.location && <span className="flex items-center gap-1"><MapPin className="size-3.5" />{m.location}</span>}</span>}
        actions={edit && (
          <>
            <IconButton label="Edit meeting" data-help="work.meeting.edit" onClick={() => quick.open({ type: 'meeting', edit: m })}><Pencil className="size-4" /></IconButton>
            <Menu items={[{ label: 'Delete meeting', danger: true, onSelect: async () => { if (await confirm({ title: 'Delete this meeting?', body: 'Its notes and recordings go to the trash. Decisions and tasks stay.', confirm: 'Delete', danger: true })) del.mutate({ type: 'meetings', id: m.id }) } }]} />
          </>
        )}>
        <div className="flex flex-wrap items-center gap-2">
          {m.attendees.length > 0 && <AvatarStack people={m.attendees} />}
          {m.project_name && <Link to={`/projects/${m.project_id}`}><Chip tone="info">{m.project_name}</Chip></Link>}
        </div>
      </PageHeader>

      <div className="flex flex-col gap-8">
        {m.agenda && (
          <Section title="Agenda">
            <Panel className="ledger overflow-hidden">
              {m.agenda.split('\n').filter((l) => l.trim()).map((l, i) => (
                <p key={i} className="flex gap-3 px-4 py-2.5"><span className="num w-5 shrink-0 text-right text-faint">{i + 1}</span><span className="min-w-0 break-words">{l.replace(/^[-*\d.)\s]+/, '')}</span></p>
              ))}
            </Panel>
          </Section>
        )}
        <Notes m={m} canEdit={edit} />
        <Decisions m={m} canEdit={edit} />
        <Section title="Action items" sub={edit ? 'Who does what, by when. Each one becomes a task.' : undefined}>
          <Panel className="ledger overflow-hidden">
            {edit && <QuickTask preset={{ meeting_id: m.id, project_id: m.project_id }} placeholder="Who does what by when" />}
            {(m.tasks ?? []).map((t) => <TaskRow key={t.id} t={t} />)}
            {!edit && !(m.tasks ?? []).length && <p className="px-4 py-3 text-slate">No action items.</p>}
          </Panel>
        </Section>
        <Section title="Recording" action={edit && <Button size="sm" variant="quiet" icon={<Mic className="size-4" />} data-help="work.meeting.record" onClick={() => setRecording(true)}>Record</Button>}>
          {voices.length === 0 ? <p className="px-1 text-slate">Record the meeting, or a quick summary after it, so whoever missed it can listen or read.</p>
            : <div className="flex flex-col gap-3">{voices.map((f) => <VoiceNote key={f.id} file={f} showAuthor />)}</div>}
        </Section>
        <Attachments entityType="meetings" entityId={m.id} canEdit={edit} title="Files" />
        <Section title="Discussion"><Comments entityType="meetings" entityId={m.id} /></Section>
      </div>

      <Sheet open={recording} onOpenChange={setRecording} title="Record meeting">
        {recording && <RecorderPanel autoStart onDone={saveRecording} />}
      </Sheet>
    </Page>
  )
}

/** Meeting notes save by themselves a moment after typing stops. */
function Notes({ m, canEdit }: { m: Meeting; canEdit: boolean }) {
  const [text, setText] = useState(m.notes ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const version = useRef(m.version)
  const timer = useRef<number>(0)
  useEffect(() => { version.current = Math.max(version.current, m.version) }, [m.version])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const queue = useRef<Promise<void>>(Promise.resolve())
  const edits = useRef(0)
  function change(v: string) {
    setText(v)
    setState('idle')
    edits.current++
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const at = edits.current
      // one save at a time, each using the version the last one returned
      queue.current = queue.current.then(async () => {
        setState('saving')
        try {
          const r = await call<Meeting>('save_meeting', { id: m.id, version: version.current, notes: v || null })
          version.current = r.version
          setState(edits.current === at ? 'saved' : 'idle')
        } catch (e) {
          toast.error((e as Error).message)
          setState('idle')
        }
      })
    }, 900)
  }
  if (!canEdit) return m.notes ? <Section title="Notes"><p className="whitespace-pre-wrap">{m.notes}</p></Section> : null
  return (
    <Section title="Notes" action={<span className="text-xs text-faint">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}</span>}>
      <textarea dir="auto" value={text} onChange={(e) => change(e.target.value)} rows={8} placeholder="What was discussed"
        className="field-sizing-content min-h-40 w-full rounded-2xl border border-rule-strong bg-sheet px-4 py-3 leading-relaxed placeholder:text-faint focus:border-indigo focus:outline-none" />
    </Section>
  )
}

function Decisions({ m, canEdit }: { m: Meeting; canEdit: boolean }) {
  const confirm = useConfirm()
  const [title, setTitle] = useState('')
  const add = useAction('save_decision', { onSuccess: () => setTitle('') })
  const del = useAction('delete_record', { success: 'Removed' })
  return (
    <Section title="Decisions" sub="What you agreed on, so nobody has to remember.">
      <Panel className="ledger overflow-hidden">
        {(m.decisions ?? []).map((d) => (
          <div key={d.id} className="flex items-start gap-3 px-4 py-3">
            <Gavel className="mt-0.5 size-4 shrink-0 text-indigo" />
            <div className="min-w-0 flex-1"><p className="font-medium">{d.title}</p>{d.details && <p className="text-sm text-slate">{d.details}</p>}<p className="text-xs text-faint">{day(d.decided_on)}</p></div>
            {canEdit && <IconButton size="sm" label="Remove decision" onClick={async () => { if (await confirm({ title: 'Remove this decision?', confirm: 'Remove', danger: true })) del.mutate({ type: 'decisions', id: d.id }) }}><Trash2 className="size-4" /></IconButton>}
          </div>
        ))}
        {canEdit && (
          <div className="flex items-center gap-3 px-4 py-2.5">
            <Gavel className="size-4 shrink-0 text-faint" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="We decided to…"
              onKeyDown={(e) => { if (e.key === 'Enter' && title.trim()) add.mutate({ meeting_id: m.id, title: title.trim(), decided_on: m.starts_at.slice(0, 10) }) }}
              className="h-9 flex-1 bg-transparent placeholder:text-faint focus:outline-none" />
            {title.trim() && <button type="button" className="text-sm font-medium text-indigo" onClick={() => add.mutate({ meeting_id: m.id, title: title.trim(), decided_on: m.starts_at.slice(0, 10) })}>Add</button>}
          </div>
        )}
        {!canEdit && !(m.decisions ?? []).length && <p className="px-4 py-3 text-slate">No decisions recorded.</p>}
      </Panel>
    </Section>
  )
}
