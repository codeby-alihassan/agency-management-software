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
import { Avatar } from '@/components/ui/bits'
import { cn } from '@/lib/cn'

const lengths = [{ m: 15, l: '15 min' }, { m: 30, l: '30 min' }, { m: 60, l: '1 hour' }, { m: 120, l: '2 hours' }]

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
  const toggle = (id: string) => set('attendee_ids', f.attendee_ids.includes(id) ? f.attendee_ids.filter((x) => x !== id) : [...f.attendee_ids, id])
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title={edit ? 'Edit meeting' : 'New meeting'}
      footer={<Button variant="primary" size="lg" block loading={save.isPending} disabled={!f.title.trim()} onClick={submit}>{edit ? 'Save' : 'Add meeting'}</Button>}>
      <div className="flex flex-col gap-4">
        <Input label="What's it about" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Weekly partners meeting" autoFocus={!edit} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
          <Input label="Time" type="time" value={f.time} onChange={(e) => set('time', e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {lengths.map((x) => (
            <button key={x.m} type="button" aria-pressed={f.minutes === x.m} onClick={() => set('minutes', x.m)}
              className={cn('h-8 rounded-full px-3 text-sm', f.minutes === x.m ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>{x.l}</button>
          ))}
        </div>
        <Input label="Where" value={f.location} onChange={(e) => set('location', e.target.value)} placeholder="Office, client's shop, Google Meet link" />
        {members.length > 1 && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate">Who's coming</p>
            <div className="flex flex-wrap gap-1.5">
              {members.filter((m) => m.status !== 'disabled').map((m) => (
                <button key={m.id} type="button" aria-pressed={f.attendee_ids.includes(m.id)} onClick={() => toggle(m.id)}
                  className={cn('flex h-9 items-center gap-2 rounded-full pr-3 pl-1 text-sm', f.attendee_ids.includes(m.id) ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>
                  <Avatar name={m.full_name} color={m.color} size={26} /> {m.id === me.id ? 'Me' : m.full_name.split(' ')[0]}
                </button>
              ))}
            </div>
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
