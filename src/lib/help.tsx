import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Info } from 'lucide-react'
import { helpTexts } from '@/help'
import { useDesktop } from '@/lib/hooks'
import { Button } from '@/components/ui/button'

/**
 * Press and hold anything marked `data-help="key"` for 2 seconds and a short explanation pops up,
 * in Roman Urdu (texts in src/help). A normal tap still does what the option does; only the long
 * hold opens the help, and the tap that ends the hold is swallowed so the option doesn't fire too.
 */

export const HOLD_MS = 2000
// The ring starts filling after a short wait, so quick taps never show it.
const RING_DELAY = 220
// Moving more than this many pixels means the person is scrolling, not holding.
const SLOP = 10

type HelpState = { key: string; rect: { top: number; left: number; bottom: number; right: number; width: number } } | null

let state: HelpState = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((s) => s())

export const help = {
  open(key: string, el?: Element | null) {
    const r = el?.getBoundingClientRect()
    state = { key, rect: r ? { top: r.top, left: r.left, bottom: r.bottom, right: r.right, width: r.width } : { top: innerHeight / 2, left: innerWidth / 2, bottom: innerHeight / 2, right: innerWidth / 2, width: 0 } }
    emit()
  },
  close() {
    state = null
    emit()
  },
  get: () => state,
  subscribe(cb: () => void) {
    subs.add(cb)
    return () => subs.delete(cb)
  },
}

export function hasHelp(key: string | null | undefined) {
  return !!key && key in helpTexts
}

/** Wires up the long press for the whole page. Returns a cleanup function. */
export function installLongPressHelp() {
  let timer: ReturnType<typeof setTimeout> | undefined
  let ringTimer: ReturnType<typeof setTimeout> | undefined
  let press: { x: number; y: number; id: number; el: Element; key: string } | null = null
  // After a hold opens the help, the click the browser sends on release must not run the option
  // (or close the help straight away). It belongs to the same press, so it comes before the next
  // pointerdown; the time limit only guards against a click that never comes.
  let swallow = 0

  const ring = document.createElement('div')
  ring.className = 'help-ring'
  ring.setAttribute('aria-hidden', 'true')
  ring.innerHTML = '<svg viewBox="0 0 44 44"><circle class="track" cx="22" cy="22" r="19"/><circle class="fill" cx="22" cy="22" r="19"/></svg>'
  document.body.appendChild(ring)

  const hideRing = () => ring.classList.remove('on')
  const showRing = (x: number, y: number, touch: boolean) => {
    // under a finger the ring would be hidden, so it sits above the finger
    ring.style.left = `${x}px`
    ring.style.top = `${touch ? y - 64 : y}px`
    ring.style.setProperty('--ring-ms', `${HOLD_MS - RING_DELAY}ms`)
    ring.classList.remove('on')
    void ring.offsetWidth // restart the fill animation
    ring.classList.add('on')
  }

  const cancel = () => {
    clearTimeout(timer)
    clearTimeout(ringTimer)
    hideRing()
    press?.el.classList.remove('help-pressing')
    press = null
  }

  const onDown = (e: PointerEvent) => {
    swallow = 0
    if (!e.isPrimary || e.button !== 0) return
    const el = (e.target as Element | null)?.closest?.('[data-help]')
    const key = el?.getAttribute('data-help')
    if (!el || !hasHelp(key)) return
    cancel()
    press = { x: e.clientX, y: e.clientY, id: e.pointerId, el, key: key! }
    const touch = e.pointerType !== 'mouse'
    ringTimer = setTimeout(() => {
      if (!press) return
      press.el.classList.add('help-pressing')
      showRing(press.x, press.y, touch)
    }, RING_DELAY)
    timer = setTimeout(() => {
      if (!press) return
      const { el: target, key: k } = press
      cancel()
      swallow = Date.now() + 15_000
      navigator.vibrate?.(18)
      getSelection()?.removeAllRanges()
      help.open(k, target)
    }, HOLD_MS)
  }
  const onMove = (e: PointerEvent) => {
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP) cancel()
  }
  const onUp = (e: PointerEvent) => {
    if (press && e.pointerId === press.id) cancel()
  }
  const onClick = (e: MouseEvent) => {
    if (Date.now() < swallow) {
      swallow = 0
      e.preventDefault()
      e.stopPropagation()
      e.stopImmediatePropagation()
    }
  }
  // Long-pressing a link on a phone opens the browser's own menu; the help replaces it.
  const onContext = (e: Event) => {
    if ((e.target as Element | null)?.closest?.('[data-help]')) e.preventDefault()
  }
  // Keyboard: "?" on a focused option opens its help.
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== '?' || e.metaKey || e.ctrlKey) return
    const el = (document.activeElement as Element | null)?.closest?.('[data-help]')
    const key = el?.getAttribute('data-help')
    if (!el || !hasHelp(key)) return
    e.preventDefault()
    help.open(key!, el)
  }

  const opts = { capture: true } as const
  addEventListener('pointerdown', onDown, opts)
  addEventListener('pointermove', onMove, opts)
  addEventListener('pointerup', onUp, opts)
  addEventListener('pointercancel', cancel, opts)
  addEventListener('scroll', cancel, opts)
  addEventListener('blur', cancel)
  addEventListener('click', onClick, opts)
  addEventListener('contextmenu', onContext, opts)
  addEventListener('keydown', onKey)
  return () => {
    cancel()
    ring.remove()
    removeEventListener('pointerdown', onDown, opts)
    removeEventListener('pointermove', onMove, opts)
    removeEventListener('pointerup', onUp, opts)
    removeEventListener('pointercancel', cancel, opts)
    removeEventListener('scroll', cancel, opts)
    removeEventListener('blur', cancel)
    removeEventListener('click', onClick, opts)
    removeEventListener('contextmenu', onContext, opts)
    removeEventListener('keydown', onKey)
  }
}

/** Mount once. Turns on the long press and shows the popup. */
export function HelpHost() {
  const s = useSyncExternalStore(help.subscribe, help.get, help.get)
  const desktop = useDesktop()
  useEffect(() => installLongPressHelp(), [])
  useEffect(() => {
    if (!s) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && help.close()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [s])
  const entry = s ? helpTexts[s.key] : null

  return createPortal(
    <AnimatePresence>
      {s && entry && (
        <motion.div key={s.key} className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="absolute inset-0 bg-[rgb(13_19_34/0.28)]" onClick={() => help.close()} aria-hidden />
          {desktop ? <Popover rect={s.rect} entry={entry} /> : <BottomCard entry={entry} />}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

function Body({ entry, titleId }: { entry: { title: string; text: string }; titleId: string }) {
  return (
    <>
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-soft text-indigo"><Info className="size-4" /></span>
        <h2 id={titleId} className="min-w-0 flex-1 text-base leading-snug font-semibold">{entry.title}</h2>
      </div>
      <p className="mt-3 text-[15px] leading-relaxed text-ink/90">{entry.text}</p>
    </>
  )
}

function BottomCard({ entry }: { entry: { title: string; text: string } }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <motion.div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="help-title"
      className="absolute inset-x-3 rounded-2xl bg-sheet p-5 shadow-lift outline-none"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
      initial={{ y: 24, scale: 0.98 }}
      animate={{ y: 0, scale: 1 }}
      exit={{ y: 16, scale: 0.98 }}
      transition={{ type: 'spring', bounce: 0.18, duration: 0.35 }}
    >
      <Body entry={entry} titleId="help-title" />
      <Button variant="secondary" block className="mt-4" onClick={() => help.close()}>Theek hai</Button>
    </motion.div>
  )
}

function Popover({ rect, entry }: { rect: NonNullable<HelpState>['rect']; entry: { title: string; text: string } }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    const gap = 10
    const below = rect.bottom + gap + h < innerHeight - 8
    const top = below ? rect.bottom + gap : Math.max(8, rect.top - gap - h)
    const left = Math.min(Math.max(8, rect.left), innerWidth - w - 8)
    setPos({ top, left })
    el.focus()
  }, [rect])
  return (
    <motion.div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="help-title"
      className="absolute w-[340px] rounded-2xl bg-sheet p-5 shadow-lift outline-none"
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      initial={{ scale: 0.97 }}
      animate={{ scale: 1 }}
      exit={{ scale: 0.97 }}
      transition={{ duration: 0.16 }}
    >
      <Body entry={entry} titleId="help-title" />
      <p className="mt-3 text-xs text-faint">Click anywhere to close</p>
    </motion.div>
  )
}
