// Writes out a voice note so a partner can read it instead of listening.
//
// Claude doesn't take audio, so this uses a speech-to-text service that speaks
// the common "/audio/transcriptions" API (OpenAI Whisper, Groq, or a
// self-hosted Whisper server). Set these secrets:
//   STT_API_KEY   the service's key (required)
//   STT_BASE_URL  default https://api.openai.com/v1
//   STT_MODEL     default whisper-1
//
// Body: { path: string, lang?: "en" | "ur" | "hi" | ... }  ->  { text, lang }
import { caller, HttpError, json, serve } from '../_shared/http.ts'

const MAX_BYTES = 25 * 1024 * 1024 // the usual upload limit for these services

serve(async (req) => {
  const { path, lang } = (await req.json().catch(() => ({}))) as { path?: unknown; lang?: unknown }
  if (typeof path !== 'string' || !path) throw new HttpError(400, 'Which voice note?')

  const { sb, companyId } = await caller(req)
  if (!path.startsWith(`${companyId}/`)) throw new HttpError(403, "You don't have permission to do this")

  const key = Deno.env.get('STT_API_KEY')
  if (!key) throw new HttpError(501, 'Writing out voice notes is not set up yet')
  const base = (Deno.env.get('STT_BASE_URL') ?? 'https://api.openai.com/v1').replace(/\/+$/, '')
  const model = Deno.env.get('STT_MODEL') ?? 'whisper-1'

  // download as the caller, so storage rules decide whether they may read it
  const { data: audio, error } = await sb.storage.from('files').download(path)
  if (error || !audio) throw new HttpError(404, 'That voice note was not found')
  if (audio.size > MAX_BYTES) throw new HttpError(413, 'This recording is too long to write out')

  const form = new FormData()
  form.append('file', audio, path.split('/').pop() || 'voice.webm')
  form.append('model', model)
  form.append('response_format', 'json')
  const language = typeof lang === 'string' && /^[a-z]{2}$/.test(lang) ? lang : undefined
  if (language) form.append('language', language)

  const res = await fetch(`${base}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  })
  if (!res.ok) {
    console.error('speech-to-text failed', res.status, (await res.text()).slice(0, 500))
    throw new HttpError(502, 'Could not write out this voice note')
  }
  const out = (await res.json()) as { text?: string }
  return json({ text: (out.text ?? '').trim(), lang: language })
})
