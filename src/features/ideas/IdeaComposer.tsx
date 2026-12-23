import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Mic, PenLine } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { call, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { uploadFile } from '@/lib/files'
import type { Idea } from '@/lib/types'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/field'
import { RecorderPanel, type Recording } from '@/components/shared/VoiceRecorder'
import { isUrdu } from '@/components/shared/VoiceNote'
import { cn } from '@/lib/cn'
import { ideaTypes, titleFrom } from './shared'

/** Capture an idea fast: speak it (default from the mic button) or type it. Details can be added later. */
export default function IdeaComposer({ open, onClose, voice, edit }: { open: boolean; onClose: () => void; voice?: boolean; edit?: Idea }) {
  const nav = useNavigate()
  const qc = useQueryClient()
  const { backend, company, categories } = useCompany()
  const [mode, setMode] = useState<'voice' | 'text'>(edit ? 'text' : voice ? 'voice' : 'text')
  const [rec, setRec] = useState<Recording | null>(null)
  const [f, setF] = useState({
    title: edit?.title ?? '',
    summary: edit?.summary ?? '',
    body: edit?.body ?? '',
    type: (edit?.type ?? 'app') as Idea['type'],
    category_id: edit?.category_id ?? '',
  })
  const [busy, setBusy] = useState(false)
  const update = useAction<Idea>('save_idea', { success: 'Saved', onSuccess: onClose })
  const cats = categories.filter((c) => c.kind === 'idea' && !c.is_archived)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))

  function takeRecording(r: Recording) {
    setRec(r)
    if (!f.title && r.transcript) set('title', titleFrom(r.transcript))
  }

  async function save() {
    if (edit) {
      update.mutate({ id: edit.id, version: edit.version, ...f, category_id: f.category_id || null, summary: f.summary || null, body: f.body || null })
      return
    }
    const title = f.title.trim() || (rec ? `Voice idea, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : '')
    if (!title) return
    setBusy(true)
    try {
      const idea = await call<Idea>('save_idea', {
        title,
        summary: f.summary.trim() || null,
        type: f.type,
        category_id: f.category_id || null,
        // a voice note sends its own "recorded a voice note" notice; don't send two
        silent: !!rec,
      })
      if (rec) {
        await uploadFile(backend, company.id, 'ideas', idea.id, rec.blob, {
          kind: 'voice',
          duration_ms: rec.duration_ms,
          waveform: rec.waveform,
          transcript: rec.transcript || undefined,
          transcript_lang: rec.lang,
          transcript_status: rec.transcript ? 'done' : backend.ai ? 'pending' : 'none',
        }).then((file) => {
          // server-side transcription, when the browser couldn't write it out live
          if (!rec.transcript && backend.ai) {
            backend.ai.transcribe(file.path, rec.lang.split('-')[0])
              .then((t) => call('update_file', { id: file.id, transcript: t.text, transcript_lang: t.lang ?? rec.lang }))
              .catch(() => call('update_file', { id: file.id, transcript_status: 'failed' }))
              .finally(() => qc.invalidateQueries())
          }
        })
      }
      qc.invalidateQueries()
      toast.success(rec ? 'Idea saved. Your partners can listen or read it.' : 'Idea saved')
      onClose()
      nav(`/ideas/${idea.id}`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const recording = mode === 'voice' && !rec
  return (
    <Sheet open={open} onOpenChange={(v) => !v && !busy && onClose()} title={edit ? 'Edit idea' : 'New idea'}
      footer={!recording && (
        <Button variant="primary" size="lg" block loading={busy || update.isPending} disabled={!edit && !rec && !f.title.trim()} onClick={save}>
          {edit ? 'Save' : 'Save idea'}
        </Button>
      )}>
      {!edit && !rec && (
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-sunk p-1">
          {([['voice', 'Speak it', Mic], ['text', 'Write it', PenLine]] as const).map(([m, label, Icon]) => (
            <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
              className={cn('flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium', mode === m ? 'bg-sheet text-ink shadow-sm' : 'text-slate')}>
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      )}

      {recording ? (
        <RecorderPanel autoStart={voice} onDone={takeRecording} onCancel={() => setMode('text')} />
      ) : (
        <div className="flex flex-col gap-4">
          {rec && (
            <div className="flex items-center justify-between rounded-xl bg-rupee-soft px-3 py-2.5 text-sm text-rupee">
              <span>Voice note ready{rec.transcript ? ', with the written version' : ''}</span>
              <button type="button" className="font-medium underline" onClick={() => setRec(null)}>Record again</button>
            </div>
          )}
          <Input label="Title" dir="auto" value={f.title} onChange={(e) => set('title', e.target.value)} autoFocus={mode === 'text' && !edit}
            placeholder={rec ? 'Optional, a short name for it' : 'e.g. WhatsApp ordering for pharmacies'} className={cn(isUrdu(f.title) && 'urdu')} />
          {!rec && (
            <Textarea label="The idea" dir="auto" rows={4} value={f.summary} onChange={(e) => set('summary', e.target.value)}
              placeholder="What is it, who is it for, why now" className={cn(isUrdu(f.summary) && 'urdu text-lg leading-loose')} />
          )}
          {edit && <Textarea label="More detail" dir="auto" rows={6} value={f.body} onChange={(e) => set('body', e.target.value)} placeholder="Research, numbers, how it could work" />}
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate">Kind</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(ideaTypes).map(([v, l]) => (
                <button key={v} type="button" onClick={() => set('type', v as Idea['type'])} aria-pressed={f.type === v}
                  className={cn('h-8 rounded-full px-3 text-sm', f.type === v ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>{l}</button>
              ))}
            </div>
          </div>
          {cats.length > 0 && (
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate">Area</p>
              <div className="flex flex-wrap gap-1.5">
                {cats.map((c) => (
                  <button key={c.id} type="button" onClick={() => set('category_id', f.category_id === c.id ? '' : c.id)} aria-pressed={f.category_id === c.id}
                    className={cn('flex h-8 items-center gap-1.5 rounded-full px-3 text-sm', f.category_id === c.id ? 'bg-ink text-on-ink' : 'bg-sunk text-slate hover:text-ink')}>
                    <span className="size-2 rounded-full" style={{ background: c.color ?? 'var(--faint)' }} />{c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}
