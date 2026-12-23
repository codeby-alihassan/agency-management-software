import { call } from './api'
import type { Backend } from './backend'
import type { FileRec } from './types'

const ext = (mime: string, name?: string) => {
  const fromName = name?.split('.').pop()
  if (fromName && fromName.length <= 5 && name?.includes('.')) return fromName.toLowerCase()
  if (mime.includes('webm')) return 'webm'
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'm4a'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mpeg')) return 'mp3'
  if (mime.includes('png')) return 'png'
  if (mime.includes('jpeg')) return 'jpg'
  if (mime.includes('pdf')) return 'pdf'
  return 'bin'
}

export async function uploadFile(backend: Backend, companyId: string, entityType: string, entityId: string, blob: Blob, opts: {
  kind?: FileRec['kind']
  name?: string
  duration_ms?: number
  waveform?: number[]
  transcript?: string
  transcript_status?: FileRec['transcript_status']
  transcript_lang?: string
  silent?: boolean
} = {}): Promise<FileRec> {
  const mime = blob.type || 'application/octet-stream'
  const path = `${companyId}/${entityType}/${entityId}/${crypto.randomUUID()}.${ext(mime, opts.name)}`
  await backend.files.upload(path, blob, mime)
  const kind = opts.kind ?? (mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'voice' : 'document')
  return call<FileRec>('add_file', {
    entity_type: entityType,
    entity_id: entityId,
    kind,
    path,
    mime,
    size: blob.size,
    name: opts.name ?? null,
    duration_ms: opts.duration_ms ?? null,
    waveform: opts.waveform ?? null,
    transcript: opts.transcript ?? null,
    transcript_status: opts.transcript_status ?? (opts.transcript ? 'done' : 'none'),
    transcript_lang: opts.transcript_lang ?? null,
    silent: opts.silent ?? false,
  })
}
