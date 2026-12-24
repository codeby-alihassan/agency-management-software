import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Mic, Pause, Play, RotateCcw, Square } from 'lucide-react'
import { duration } from '@/lib/dates'
import { useLocalState } from '@/lib/hooks'
import { cn } from '@/lib/cn'
import { isUrdu } from './VoiceNote'

export interface Recording {
  blob: Blob
  duration_ms: number
  waveform: number[]
  transcript: string
  lang: string
}

type SR = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}
const SpeechRecognition = (globalThis as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
  ?? (globalThis as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition

export const canTranscribeLive = !!SpeechRecognition
export const languages = [
  { value: 'en-US', label: 'English' },
  { value: 'ur-PK', label: 'اردو' },
  { value: 'hi-IN', label: 'Hindi' },
  { value: 'en-PK', label: 'English (PK)' },
]
const MAX_MS = 15 * 60_000

function pickMime() {
  const opts = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']
  return opts.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m)) ?? ''
}

/** Records audio with a live level meter and (where the browser supports it) a live written version. */
export function useRecorder(lang: string) {
  const [state, setState] = useState<'idle' | 'recording' | 'paused' | 'done' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [levels, setLevels] = useState<number[]>([])
  const [text, setText] = useState('')
  const [interim, setInterim] = useState('')
  const [result, setResult] = useState<Recording | null>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const stream = useRef<MediaStream | null>(null)
  const ctx = useRef<AudioContext | null>(null)
  const peaks = useRef<number[]>([])
  const raf = useRef(0)
  const started = useRef(0)
  const pausedFor = useRef(0)
  const pausedAt = useRef(0)
  const sr = useRef<SR | null>(null)
  const finalText = useRef('')
  const want = useRef(false)

  const cleanup = useCallback(() => {
    cancelAnimationFrame(raf.current)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    ctx.current?.close().catch(() => {})
    ctx.current = null
    want.current = false
    try { sr.current?.abort() } catch { /* not running */ }
    sr.current = null
  }, [])
  useEffect(() => cleanup, [cleanup])

  function startRecognition() {
    if (!SpeechRecognition) return
    const r = new SpeechRecognition()
    r.lang = lang
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) finalText.current = (finalText.current + ' ' + res[0].transcript).trim()
        else live += res[0].transcript
      }
      setText(finalText.current)
      setInterim(live)
    }
    r.onerror = () => {}
    // Chrome stops recognising after a pause in speech; keep it going while we record
    r.onend = () => { if (want.current) try { r.start() } catch { /* already started */ } }
    sr.current = r
    try { r.start() } catch { /* ignore */ }
  }

  async function start() {
    setError(null)
    setResult(null)
    setText('')
    setInterim('')
    finalText.current = ''
    peaks.current = []
    chunks.current = []
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      stream.current = s
      const mime = pickMime()
      const mr = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 48_000 } : undefined)
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
      mr.onstop = () => {
        const ms = Date.now() - started.current - pausedFor.current
        const blob = new Blob(chunks.current, { type: mr.mimeType || mime || 'audio/webm' })
        const wf = downsample(peaks.current, 64)
        setResult({ blob, duration_ms: ms, waveform: wf, transcript: finalText.current.trim(), lang })
        setState('done')
        cleanup()
      }
      mr.start(1000)
      rec.current = mr
      // level meter
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ac = new AC()
      ctx.current = ac
      const src = ac.createMediaStreamSource(s)
      const an = ac.createAnalyser()
      an.fftSize = 1024
      src.connect(an)
      const buf = new Uint8Array(an.fftSize)
      let last = 0
      const tick = (t: number) => {
        raf.current = requestAnimationFrame(tick)
        if (rec.current?.state !== 'recording') return
        if (t - last < 60) return
        last = t
        an.getByteTimeDomainData(buf)
        let peak = 0
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128) / 128)
        const v = Math.min(1, peak * 1.6)
        peaks.current.push(v)
        setLevels((l) => [...l.slice(-59), v])
        const ms = Date.now() - started.current - pausedFor.current
        setElapsed(ms)
        if (ms >= MAX_MS) stop()
      }
      raf.current = requestAnimationFrame(tick)
      started.current = Date.now()
      pausedFor.current = 0
      want.current = true
      startRecognition()
      setState('recording')
      navigator.vibrate?.(15)
    } catch (e) {
      cleanup()
      const name = (e as Error).name
      setError(name === 'NotAllowedError' ? 'Microphone access was blocked. Allow it in your browser’s site settings, then try again.'
        : name === 'NotFoundError' ? 'No microphone found on this device.' : 'Recording could not start on this device.')
      setState('error')
    }
  }
  function pause() {
    if (rec.current?.state !== 'recording') return
    rec.current.pause()
    pausedAt.current = Date.now()
    want.current = false
    try { sr.current?.stop() } catch { /* ignore */ }
    setState('paused')
  }
  function resume() {
    if (rec.current?.state !== 'paused') return
    rec.current.resume()
    pausedFor.current += Date.now() - pausedAt.current
    want.current = true
    try { sr.current?.start() } catch { /* ignore */ }
    setState('recording')
  }
  function stop() {
    want.current = false
    try { sr.current?.stop() } catch { /* ignore */ }
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
    navigator.vibrate?.(10)
  }
  function reset() {
    cleanup()
    setResult(null)
    setLevels([])
    setElapsed(0)
    setText('')
    setInterim('')
    setState('idle')
  }
  return { state, error, elapsed, levels, text, interim, result, start, pause, resume, stop, reset, setText }
}

function downsample(a: number[], n: number) {
  if (!a.length) return []
  return Array.from({ length: n }, (_, i) => {
    const s = Math.floor((i * a.length) / n)
    const e = Math.max(s + 1, Math.floor(((i + 1) * a.length) / n))
    return Math.round(Math.max(...a.slice(s, e)) * 100) / 100
  })
}

/** Big, thumb-friendly recorder. Calls onDone with the recording and the (editable) written version. */
export function RecorderPanel({ onDone, autoStart, onCancel }: { onDone: (r: Recording) => void; autoStart?: boolean; onCancel?: () => void }) {
  const [lang, setLang] = useLocalState('cos.voice.lang', 'en-US')
  const r = useRecorder(lang)
  const [edited, setEdited] = useState<string | null>(null)
  const preview = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const started = useRef(false)
  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true
      r.start()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart])
  useEffect(() => {
    if (!r.result) return
    const u = URL.createObjectURL(r.result.blob)
    const a = new Audio(u)
    a.onended = () => setPlaying(false)
    preview.current = a
    return () => { a.pause(); URL.revokeObjectURL(u) }
  }, [r.result])

  const live = r.state === 'recording' || r.state === 'paused'
  const transcript = edited ?? r.result?.transcript ?? ''

  return (
    <div data-busy={r.state !== 'idle' && r.state !== 'error' ? '' : undefined} className="flex flex-col items-center gap-5 py-2">
      {!live && !r.result && (
        <label className="flex items-center gap-2 text-sm text-slate">
          I'll speak in
          <span className="relative">
            <select value={lang} onChange={(e) => setLang(e.target.value)}
              className="h-9 appearance-none rounded-lg border border-rule-strong bg-sheet pr-8 pl-3 text-sm font-medium text-ink focus:border-indigo focus:outline-none">
              {languages.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-faint" aria-hidden />
          </span>
        </label>
      )}

      {!r.result && (
        <>
          <div className="flex h-20 w-full items-center justify-center gap-[3px] overflow-hidden" aria-hidden>
            {Array.from({ length: 60 }, (_, i) => {
              const v = r.levels[r.levels.length - 60 + i] ?? 0
              return <span key={i} className={cn('w-[3px] rounded-full transition-[height] duration-75', r.state === 'recording' ? 'bg-khata' : 'bg-rule-strong')} style={{ height: `${Math.max(4, v * 100)}%` }} />
            })}
          </div>
          <p className="num text-3xl font-semibold tracking-tight">{duration(r.elapsed)}</p>
          <div className="flex items-center gap-6">
            {live && (
              <button type="button" onClick={r.state === 'paused' ? r.resume : r.pause} aria-label={r.state === 'paused' ? 'Resume' : 'Pause'}
                className="inline-flex size-12 items-center justify-center rounded-full bg-sunk text-ink">
                {r.state === 'paused' ? <Mic className="size-5" /> : <Pause className="size-5" />}
              </button>
            )}
            <button
              type="button"
              onClick={live ? r.stop : r.start}
              aria-label={live ? 'Stop recording' : 'Start recording'}
              className={cn('relative inline-flex size-20 items-center justify-center rounded-full text-white shadow-lift transition-transform active:scale-95', live ? 'bg-ink' : 'bg-khata')}
            >
              {r.state === 'recording' && <span className="absolute inset-0 animate-ping rounded-full bg-khata/30 motion-reduce:hidden" />}
              {live ? <Square className="size-7" fill="currentColor" /> : <Mic className="size-8" />}
            </button>
            {live && <span className="size-12" />}
          </div>
          <p className="text-sm text-slate">{r.state === 'idle' ? 'Tap to start recording' : r.state === 'paused' ? 'Paused' : 'Recording. Tap the square when you’re done.'}</p>
          {r.error && <p className="rounded-lg bg-khata-soft px-3 py-2 text-sm text-khata">{r.error}</p>}
          {live && (r.text || r.interim) && (
            <p dir="auto" className={cn('max-h-32 w-full overflow-y-auto rounded-xl bg-sunk px-3 py-2 text-slate', isUrdu(r.text + r.interim) && 'urdu text-lg leading-loose')}>
              {r.text} <span className="text-faint">{r.interim}</span>
            </p>
          )}
          {live && !canTranscribeLive && <p className="text-center text-xs text-faint">This browser can't write speech out live. You can type the written version after recording.</p>}
          {onCancel && !live && <button type="button" onClick={onCancel} className="text-sm text-slate underline">Write instead</button>}
        </>
      )}

      {r.result && (
        <div className="flex w-full flex-col gap-4">
          <div className="flex items-center gap-3 rounded-2xl bg-sheet p-3">
            <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={() => {
              const a = preview.current
              if (!a) return
              if (a.paused) { a.play(); setPlaying(true) } else { a.pause(); setPlaying(false) }
            }} className="inline-flex size-11 items-center justify-center rounded-full bg-ink text-on-ink">
              {playing ? <Pause className="size-4" fill="currentColor" /> : <Play className="size-4" fill="currentColor" />}
            </button>
            <div className="flex h-9 flex-1 items-center gap-[2px]">
              {r.result.waveform.map((v, i) => <span key={i} className="flex-1 rounded-full bg-rule-strong" style={{ height: `${Math.max(10, v * 100)}%` }} />)}
            </div>
            <span className="num text-sm text-slate">{duration(r.result.duration_ms)}</span>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-slate">Written version {canTranscribeLive ? '(check and fix it)' : '(optional)'}</span>
            <textarea dir="auto" rows={4} value={transcript} onChange={(e) => setEdited(e.target.value)}
              placeholder="So partners can read it instead of listening"
              className={cn('rounded-xl border border-rule-strong bg-sheet px-3 py-2.5 text-base focus:border-indigo focus:outline-none', isUrdu(transcript) && 'urdu text-lg leading-loose')} />
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => { setEdited(null); r.reset() }} className="inline-flex h-12 items-center gap-2 rounded-xl px-4 font-medium text-slate hover:bg-sunk">
              <RotateCcw className="size-4" /> Record again
            </button>
            <button type="button" onClick={() => onDone({ ...r.result!, transcript: transcript.trim() })} className="h-12 flex-1 rounded-xl bg-ink font-medium text-on-ink">Use this recording</button>
          </div>
        </div>
      )}
    </div>
  )
}
