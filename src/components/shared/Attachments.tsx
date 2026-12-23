import { useEffect, useRef, useState } from 'react'
import { FileText, ImageIcon, Paperclip, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { call, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { uploadFile } from '@/lib/files'
import { ago } from '@/lib/dates'
import type { FileRec } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'

export function useFileUrl(path: string | null | undefined) {
  const { backend } = useCompany()
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    let made: string | null = null
    if (!path) return
    backend.files.url(path).then((u) => {
      made = u
      if (alive) setUrl(u)
    }).catch(() => alive && setUrl(null))
    return () => {
      alive = false
      if (made?.startsWith('blob:')) URL.revokeObjectURL(made)
    }
  }, [path, backend])
  return url
}

function Thumb({ f }: { f: FileRec }) {
  const url = useFileUrl(f.kind === 'image' ? f.path : null)
  if (f.kind === 'image' && url) return <img src={url} alt="" className="size-10 rounded-md object-cover" />
  return (
    <span className="inline-flex size-10 items-center justify-center rounded-md bg-sunk text-slate">
      {f.kind === 'image' ? <ImageIcon className="size-4" /> : <FileText className="size-4" />}
    </span>
  )
}

/** Non-voice files on any record: list, open, add, remove. */
export function Attachments({ entityType, entityId, canEdit, title = 'Files' }: { entityType: string; entityId: string; canEdit: boolean; title?: string }) {
  const { backend, company, me, can } = useCompany()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const files = useApi<FileRec[]>('list_files', { entity_type: entityType, entity_id: entityId })
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const list = (files.data ?? []).filter((f) => f.kind !== 'voice')

  async function add(fl: FileList | null) {
    if (!fl?.length) return
    setBusy(true)
    try {
      for (const file of Array.from(fl)) {
        if (file.size > 50 * 1024 * 1024) { toast.error(`${file.name} is larger than 50 MB`); continue }
        await uploadFile(backend, company.id, entityType, entityId, file, { name: file.name })
      }
      await qc.invalidateQueries()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  async function open(f: FileRec) {
    try {
      const u = await backend.files.url(f.path)
      window.open(u, '_blank', 'noopener')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  async function remove(f: FileRec) {
    if (!(await confirm({ title: `Remove ${f.name ?? 'this file'}?`, confirm: 'Remove', danger: true }))) return
    try {
      await call('delete_record', { type: 'files', id: f.id })
      await qc.invalidateQueries()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  if (!canEdit && list.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-slate">{title}</h3>
        {canEdit && (
          <>
            <input ref={input} type="file" multiple hidden onChange={(e) => add(e.target.files)} />
            <Button size="sm" variant="quiet" loading={busy} icon={<Paperclip className="size-4" />} onClick={() => input.current?.click()}>Attach</Button>
          </>
        )}
      </div>
      {list.length > 0 && (
        <ul className="ledger overflow-hidden rounded-xl bg-sheet">
          {list.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-2">
              <button type="button" onClick={() => open(f)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Thumb f={f} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{f.name ?? 'File'}</span>
                  <span className="block text-xs text-slate">{f.created_by_name} · {ago(f.created_at)}{f.size ? ` · ${Math.max(1, Math.round(f.size / 1024))} KB` : ''}</span>
                </span>
              </button>
              {canEdit && (f.created_by === me.id || can('people.manage')) && (
                <button type="button" aria-label="Remove file" onClick={() => remove(f)} className="rounded-md p-2 text-faint hover:bg-sunk hover:text-khata"><Trash2 className="size-4" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
