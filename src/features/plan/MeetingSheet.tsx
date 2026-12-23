import { useState } from 'react'
import { addMinutes, differenceInMinutes, format, parseISO } from 'date-fns'
import { useNavigate } from 'react-router'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { today } from '@/lib/dates'
import type { Meeting, Project } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { PeopleChecklist } from '@/features/projects/shared'

const lengths = [
  { m: 15, l: '15 minutes' },
  { m: 30, l: '30 minutes' },
  { m: 45, l: '45 minutes' },
  { m: 60, l: '1 hour' },
  { m: 90, l: '1½ hours' },
  { m: 120, l: '2 hours' },
  { m: 180, l: '3 hours' },
]

function lengthLabel(m: number) {
  if (m < 60) return `${m} minutes`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest ? `${h} h ${rest} min` : `${h} hours`
}

export default function MeetingSheet({ open, onClose, edit, preset }: { open: boolean; onClose: () => void; edit?: Meeting; preset?: Partial<Meeting> }) {
  const nav = useNavigate()
  const { members, me, can } = useCompany()
  const projects = useApi<Project[]>('list_projects', can('projects.view') ? {} : null)
  const src = { ...preset, ...edit }
  const start = src.starts_at ? parseISO(src.starts_at) : null
  const [f, setF] = useState({
    title: src.title ?? '',
    date: start ? format(start, 'yyyy-MM-dd') : today(),
    time: start ? format(start, 'HH:mm') : '11:00',
    minutes: start && src.ends_at ? differenceInMinutes(parseISO(src.ends_at), start) : 60,
    location: src.location ?? '',
    attendee_ids: src.attendee_ids ?? members.filter((m) => m.status !== 'disabled').map((m) => m.id),
    project_id: src.project_id ?? '',
    agenda: src.agenda ?? '',
  })
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const save = useAction<Meeting>('save_meeting', { success: edit ? 'Saved' : 'Meeting added', onSuccess: (m) => { onClose(); if (!edit) nav(`/plan/meetings/${m.id}`) } })
  function submit() {
    const s = new Date(`${f.date}T${f.time}`)
    save.mutate({
      ...(edit ? { id: edit.id, version: edit.version } : {}),
      title: f.title, starts_at: s.toISOString(), ends_at: addMinutes(s, f.minutes).toISOString(),
      location: f.location || null, attendee_ids: f.attendee_ids, project_id: f.project_id || null, agenda: f.agenda || null,
    })
  }
  // people who left stay ticked on old meetings, so they are listed too
  const people = members.filter((m) => m.status !== 'disabled' || f.attendee_ids.includes(m.id))
  const valid = !!f.title.trim() && !!f.date && !!f.time

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Edit meeting' : 'New meeting'}
      footer={<Button variant="primary" size="lg" block loading={save.isPending} disabled={!valid} onClick={submit}>{edit ? 'Save' : 'Add meeting'}</Button>}>
      <div className="flex flex-col gap-4">
        <Input label="What's it about" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Weekly partners meeting" autoFocus={!edit} />
        <Input label="Date" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
        <Input label="Starts at" type="time" value={f.time} onChange={(e) => set('time', e.target.value)} />
        <Select label="How long" value={String(f.minutes)} onChange={(e) => set('minutes', Number(e.target.value))}>
          {lengths.map((x) => <option key={x.m} value={x.m}>{x.l}</option>)}
          {f.minutes > 0 && !lengths.some((x) => x.m === f.minutes) && <option value={f.minutes}>{lengthLabel(f.minutes)}</option>}
        </Select>
        <Input label="Where" value={f.location} onChange={(e) => set('location', e.target.value)} placeholder="Office, client's shop, Google Meet link" />
        {members.length > 1 && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate">Who's coming</p>
            <PeopleChecklist label="Who's coming" people={people} value={f.attendee_ids} onChange={(ids) => set('attendee_ids', ids)} meId={me.id} />
          </div>
        )}
        {(projects.data ?? []).length > 0 && (
          <Select label="About a project" value={f.project_id} onChange={(e) => set('project_id', e.target.value)} placeholder="No">
            {projects.data!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        )}
        <Textarea label="Agenda" value={f.agenda} onChange={(e) => set('agenda', e.target.value)} rows={4} placeholder={'One point per line\nLast month’s numbers\nHiring\nNew product'} />
      </div>
    </Sheet>
  )
}
