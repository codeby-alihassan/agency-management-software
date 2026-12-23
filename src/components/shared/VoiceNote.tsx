import { useEffect, useRef, useState } from 'react'
import { Pause, Play, FileText, Check } from 'lucide-react'
import { call } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { duration, ago } from '@/lib/dates'
import type { FileRec } from '@/lib/types'
import { Avatar } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useFileUrl } from './Attachments'

const RTL = /[؀-ۿݐ-ݿ]/
export const isUrdu = (s?: string | null) => !!s && RTL.test(s)

let current: HTMLAudioElement | null = null

/** Plays a voice note: waveform scrubber, speed, written version, who has heard it. */
export function VoiceNote({ file, compact, showAuthor, defaultOpen }: { file: FileRec; compact?: boolean; showAuthor?: boolean; defaultOpen?: boolean }) {
  const { me, backend } = useCompany()
  const qc = useQueryClient()
  const url = useFileUrl(file.path)
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [rate, setRate] = useState(1)
  const [read, setRead] = useState(!!defaultOpen)
  const [made, setMade] = useState<string | null>(null)
  const [shortening, setShortening] = useState(false)
  const short = made ?? file.summary
  const canShorten = !!backend.ai && !short && (file.transcript?.length ?? 0) > 280
  const marked = useRef(file.heard_by_me || file.created_by === me.id)
  const total = (file.duration_ms ?? 0) / 1000
  const peaks = file.waveform?.length ? file.waveform : Array.from({ length: 48 }, (_, i) => 0.25 + 0.2 * Math.abs(Math.sin(i * 1.7)))
  const bars = compact ? 32 : 48
  const shown = resample(peaks, bars)
  const progress = total ? pos / total : 0
  const unheard = !file.heard_by_me && file.created_by !== me.id

  useEffect(() => () => audio.current?.pause(), [])

  function ensure() {
    if (!audio.current && url) {
      const a = new Audio(url)
      a.preload = 'auto'
      a.playbackRate = rate
      a.ontimeupdate = () => {
        setPos(a.currentTime)
        if (!marked.current && a.currentTime > Math.min(2, total * 0.3)) {
          marked.current = true
          call('listen_file', { id: file.id }).then(() => qc.invalidateQueries()).catch(() => {})
        }
      }
      a.onended = () => { setPlaying(false); setPos(0) }
      a.onpause = () => setPlaying(false)
      a.onplay = () => setPlaying(true)
      audio.current = a
    }
    return audio.current
  }
  function toggle() {
    const a = ensure()
    if (!a) return
    if (a.paused) {
      if (current && current !== a) current.pause()
      current = a
      a.play().catch(() => setPlaying(false))
    } else a.pause()
  }
  function seek(e: React.PointerEvent<HTMLDivElement>) {
    const a = ensure()
    if (!a || !total) return
    const r = e.currentTarget.getBoundingClientRect()
    a.currentTime = Math.max(0, Math.min(total, ((e.clientX - r.left) / r.width) * total))
    setPos(a.currentTime)
  }
  function cycleRate() {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1
    setRate(next)
    if (audio.current) audio.current.playbackRate = next
  }
  async function shorten() {
    if (!backend.ai || !file.transcript) return
    setShortening(true)
    try {
      const r = await backend.ai.summarize(file.transcript)
      setMade(r.summary)
      setRead(true)
      // keep it for everyone; someone who can only view still sees it here
      call('update_file', { id: file.id, summary: r.summary }).then(() => qc.invalidateQueries()).catch(() => {})
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setShortening(false)
    }
  }
  const listeners = file.listened_by.filter((l) => l.member_id !== file.created_by)

  return (
    <div className={cn('flex flex-col gap-2', !compact && 'rounded-2xl bg-sheet p-3')}>
      {showAuthor && (
        <div className="flex items-center gap-2 text-sm">
          <Avatar name={file.created_by_name} color={file.created_by_color} size={22} />
          <span className="font-medium">{file.created_by === me.id ? 'You' : file.created_by_name}</span>
          <span className="text-faint">{ago(file.created_at)}</span>
          {unheard && <span className="ml-auto rounded-full bg-saffron-soft px-2 py-0.5 text-xs font-medium text-saffron">New</span>}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="button" onClick={toggle} disabled={!url} data-help="ideas.voice.play" aria-label={playing ? 'Pause' : 'Play voice note'}
          className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-ink text-on-ink transition-transform active:scale-95 disabled:opacity-40', compact ? 'size-9' : 'size-11')}>
          {playing ? <Pause className="size-4" fill="currentColor" /> : <Play className="size-4 translate-x-px" fill="currentColor" />}
        </button>
        <div className="flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-[2px]" onPointerDown={seek} role="slider" aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(pos)} tabIndex={-1}>
          {shown.map((v, i) => (
            <span key={i} className={cn('flex-1 rounded-full transition-colors', i / bars < progress ? 'bg-ink' : unheard ? 'bg-saffron/50' : 'bg-rule-strong')}
              style={{ height: `${Math.max(12, v * 100)}%` }} />
          ))}
        </div>
        <span className="num w-10 shrink-0 text-right text-xs text-slate">{duration(((playing || pos ? total - pos : total) * 1000))}</span>
        <button type="button" onClick={cycleRate} className="num h-7 w-10 shrink-0 rounded-full bg-sunk text-xs font-medium text-slate hover:text-ink" aria-label="Playback speed">{rate}×</button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1 text-xs text-slate">
        {file.transcript ? (
          <button type="button" onClick={() => setRead(!read)} className="flex items-center gap-1 font-medium text-indigo">
            <FileText className="size-3.5" /> {read ? 'Hide written version' : 'Read instead'}
          </button>
        ) : file.transcript_status === 'pending' ? <span>Writing it out…</span>
          : file.transcript_status === 'failed' ? <span>Couldn’t write this one out</span> : null}
        {canShorten && (
          <button type="button" onClick={shorten} disabled={shortening} className="font-medium text-indigo disabled:text-slate">
            {shortening ? 'Shortening…' : 'Short version'}
          </button>
        )}
        {listeners.length > 0 && (
          <span className="flex items-center gap-1"><Check className="size-3.5 text-rupee" /> Heard by {listeners.map((l) => (l.member_id === me.id ? 'you' : l.name.split(' ')[0])).join(', ')}</span>
        )}
      </div>
      {read && file.transcript && (
        <div className="flex flex-col gap-2">
          {short && (
            <div className="rounded-xl border border-rule px-3 py-2">
              <p className="text-xs font-medium text-slate">Short version</p>
              <p dir="auto" className={cn('whitespace-pre-wrap', isUrdu(short) && 'urdu text-lg leading-loose')}>{short}</p>
            </div>
          )}
          <p dir="auto" className={cn('rounded-xl bg-sunk px-3 py-2 whitespace-pre-wrap', isUrdu(file.transcript) && 'urdu text-lg leading-loose')}>{file.transcript}</p>
        </div>
      )}
    </div>
  )
}

function resample(a: number[], n: number) {
  if (a.length === n) return a
  return Array.from({ length: n }, (_, i) => {
    const s = Math.floor((i * a.length) / n)
    const e = Math.max(s + 1, Math.floor(((i + 1) * a.length) / n))
    return Math.max(...a.slice(s, e))
  })
}
