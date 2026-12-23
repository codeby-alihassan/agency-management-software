import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { call, useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { ago } from '@/lib/dates'
import type { Doc } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Chip, Empty, Section, Segmented, Skeleton } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { useConfirm } from '@/components/ui/confirm'
import { Comments } from '@/components/shared/Comments'
import { Markdown } from '@/components/shared/Markdown'
import { docKinds } from './shared'

export default function DocEditor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const q = useApi<Doc>('get_doc', { id })
  if (q.error) return <Page width="narrow"><Empty title="This document couldn't be opened">{q.error.message}</Empty></Page>
  if (!q.data) return <Page width="narrow"><Skeleton className="h-96" /></Page>
  return <Editor key={q.data.id} doc={q.data} startEditing={params.get('edit') === '1'} />
}

function Editor({ doc, startEditing }: { doc: Doc; startEditing: boolean }) {
  const nav = useNavigate()
  const qc = useQueryClient()
  const { can } = useCompany()
  const confirm = useConfirm()
  const editable = can('plan.edit')
  const [mode, setMode] = useState<'read' | 'write'>(startEditing && editable ? 'write' : 'read')
  const [title, setTitle] = useState(doc.title)
  const [body, setBody] = useState(doc.body ?? '')
  const [state, setState] = useState<'saved' | 'dirty' | 'saving' | 'conflict'>('saved')
  const version = useRef(doc.version)
  const timer = useRef<number>(0)
  const del = useAction('delete_record', { success: 'Document deleted', onSuccess: () => nav('/plan/docs') })

  // If someone else saved a newer version while you're not typing, show theirs.
  // (A copy older than your own last save is just a stale read and is ignored.)
  useEffect(() => {
    if (state === 'saved' && doc.version > version.current) {
      version.current = doc.version
      setTitle(doc.title)
      setBody(doc.body ?? '')
    }
  }, [doc, state])

  // Saves run one after another, each with the version the previous one returned
  const queue = useRef<Promise<void>>(Promise.resolve())
  const edits = useRef(0)
  function persist(patch: Partial<Doc>) {
    const at = edits.current
    queue.current = queue.current.then(async () => {
      setState('saving')
      try {
        const r = await call<Doc>('save_doc', { id: doc.id, version: version.current, ...patch })
        version.current = r.version
        setState(edits.current === at ? 'saved' : 'dirty')
        qc.invalidateQueries({ queryKey: ['list_docs'] })
        qc.invalidateQueries({ queryKey: ['get_doc'] })
      } catch (e) {
        const msg = (e as Error).message
        if (/changed|version/i.test(msg)) {
          setState('conflict')
          toast.error('Someone else changed this document. Copy your text, then reload to see their version.')
        } else {
          setState('dirty')
          toast.error(msg)
        }
      }
    })
    return queue.current
  }
  function edit(next: { title?: string; body?: string }) {
    if (next.title !== undefined) setTitle(next.title)
    if (next.body !== undefined) setBody(next.body)
    if (state === 'conflict') return
    edits.current++
    setState('dirty')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => persist({ title: next.title ?? title, body: next.body ?? body }), 1200)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const status = state === 'saving' ? 'Saving…' : state === 'dirty' ? 'Not saved yet' : state === 'conflict' ? 'Not saved: changed by someone else' : `Saved ${ago(doc.updated_at)}${doc.updated_by_name ? ` by ${doc.updated_by_name}` : ''}`

  return (
    <Page width="narrow">
      <PageHeader back="/plan/docs" title={mode === 'write' ? 'Editing' : title}
        sub={<span className="flex flex-wrap items-center gap-2"><Chip>{docKinds[doc.kind].label}</Chip>{doc.status === 'draft' && <Chip tone="warn">Draft</Chip>}<span className={state === 'conflict' ? 'text-khata' : ''}>{status}</span></span>}
        actions={editable && (
          <>
            <Segmented size="sm" value={mode} onChange={(m) => { if (m === 'read' && state === 'dirty') { window.clearTimeout(timer.current); persist({ title, body }) } setMode(m) }}
              options={[{ value: 'read', label: 'Read' }, { value: 'write', label: 'Write' }]} />
            <Menu items={[
              { label: doc.status === 'draft' ? 'Mark as final' : 'Mark as draft', onSelect: () => persist({ status: doc.status === 'draft' ? 'active' : 'draft' }).then(() => qc.invalidateQueries()) },
              { label: doc.status === 'archived' ? 'Restore' : 'Archive', onSelect: () => persist({ status: doc.status === 'archived' ? 'active' : 'archived' }).then(() => qc.invalidateQueries()) },
              { label: 'Delete', danger: true, onSelect: async () => { if (await confirm({ title: `Delete "${title}"?`, confirm: 'Delete', danger: true })) del.mutate({ type: 'docs', id: doc.id }) } },
            ]} />
          </>
        )} />

      {(doc.idea_title || doc.project_name) && (
        <p className="mb-4 text-sm text-slate">For {doc.idea_title ? <Link className="underline" to={`/ideas/${doc.idea_id}`}>{doc.idea_title}</Link> : <Link className="underline" to={`/projects/${doc.project_id}`}>{doc.project_name}</Link>}</p>
      )}

      {mode === 'write' ? (
        <div className="flex flex-col gap-3">
          <input value={title} onChange={(e) => edit({ title: e.target.value })} aria-label="Title" dir="auto"
            className="h-12 w-full rounded-xl border border-rule-strong bg-sheet px-4 text-xl font-semibold focus:border-indigo focus:outline-none" />
          <textarea value={body} onChange={(e) => edit({ body: e.target.value })} aria-label="Document" dir="auto"
            placeholder="Write here. # for a heading, - for a list, **bold**, [ ] for a checkbox."
            className="field-sizing-content min-h-[60vh] w-full rounded-xl border border-rule-strong bg-sheet px-4 py-3 font-[inherit] leading-relaxed focus:border-indigo focus:outline-none" />
          <p className="text-xs text-faint"># Heading · - list · 1. numbered · [ ] checkbox · **bold** · *italic* · [link](https://…)</p>
        </div>
      ) : body.trim() ? <Markdown text={body} className="text-[17px]" /> : (
        <Empty title="Empty document" action={editable && <Button onClick={() => setMode('write')}>Start writing</Button>} />
      )}

      <Section className="mt-10" title="Comments"><Comments entityType="docs" entityId={doc.id} placeholder="Suggest a change or ask a question" /></Section>
    </Page>
  )
}
