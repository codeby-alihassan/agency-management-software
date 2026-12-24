import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router'
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useTransform } from 'motion/react'
import { Cloud, HardDrive, Mic, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { cn } from '@/lib/cn'
import { call, useApi } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDesktop, useLocalState, useOnline } from '@/lib/hooks'
import type { Dashboard, Notification } from '@/lib/types'
import { HelpHost } from '@/lib/help'
import { Avatar } from '@/components/ui/bits'
import { PushAsk, PushCard } from '@/features/notifications/PushPrompt'
import { useWho, WhoList, WhoScreen } from '@/components/shared/Who'
import { useAutoUpdate } from '@/lib/update'
import { Sheet } from '@/components/ui/sheet'
import { quick } from './quick'
import { QuickHost } from './QuickHost'
import { CommandPalette } from './CommandPalette'
import { drawer, useDrawerOpen } from './drawer'
import { lastPlace, rememberPlace } from './places'
import {
  firstItem, locate, mainSections, sections, visibleSection,
  type BadgeKey, type Located, type NavItem, type NavSection, type SectionKey,
} from './nav'

type Badges = Partial<Record<BadgeKey, number>>

// ───────────────────────────── data

function useUnread() {
  const q = useApi<{ unread: number; items: Notification[] }>('notifications', { limit: 20 }, { refetchInterval: 60_000 })
  const seen = useRef<string | null>(null)
  useEffect(() => {
    const top = q.data?.items[0]
    if (!top) return
    if (seen.current && seen.current !== top.id && !top.read_at) {
      toast(top.title, { description: top.body ?? undefined })
    }
    seen.current = top.id
  }, [q.data])

  // Opening the thing a notification points to counts as reading it
  const { pathname } = useLocation()
  const qc = useQueryClient()
  const sent = useRef(new Set<string>())
  useEffect(() => {
    const ids = (q.data?.items ?? []).filter((n) => !n.read_at && n.link?.split('?')[0] === pathname && !sent.current.has(n.id)).map((n) => n.id)
    if (!ids.length) return
    ids.forEach((id) => sent.current.add(id))
    call('read_notifications', { ids }).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }), () => ids.forEach((id) => sent.current.delete(id)))
  }, [pathname, q.data, qc])
  return q.data?.unread ?? 0
}

/** Red counts on the menu: what needs someone's attention. A negative number shows as a dot. */
function useBadges(unread: number): Badges {
  const q = useApi<Dashboard>('dashboard', {}, { refetchInterval: 120_000 })
  const att = q.data?.attention ?? []
  const get = (k: string) => att.find((a) => a.kind === k)
  return {
    unread,
    tasks_due: get('tasks_due')?.count ?? 0,
    approvals: get('approvals')?.count || (get('distribute') ? -1 : 0),
    bills: get('bills')?.count ?? 0,
    unheard: get('unheard')?.count ?? 0,
    overdue_payments: get('overdue_payments') ? -1 : 0,
  }
}

function itemBadge(item: NavItem, b: Badges) {
  return item.badge ? (b[item.badge] ?? 0) : 0
}

function sectionBadge(s: NavSection, b: Badges) {
  let sum = 0
  let dot = false
  for (const g of s.groups) {
    for (const item of g.items) {
      const v = itemBadge(item, b)
      if (v > 0) sum += v
      else if (v < 0) dot = true
    }
  }
  return sum || (dot ? -1 : 0)
}

/** What the + at the top of each section's list adds. */
function sectionAction(key: SectionKey, can: (p: string) => boolean): { label: string; help: string; run: () => void } | null {
  switch (key) {
    case 'work': return can('plan.edit') ? { label: 'New task', help: 'common.new.task', run: () => quick.open({ type: 'task' }) } : null
    case 'money': return can('finance.edit') ? { label: 'New money entry', help: 'common.new.txn', run: () => quick.open({ type: 'txn' }) } : null
    case 'ideas': return can('ideas.edit') ? { label: 'New idea', help: 'common.new.idea', run: () => quick.open({ type: 'idea' }) } : null
    case 'plans': return can('plan.edit') ? { label: 'New goal', help: 'common.new.goal', run: () => quick.open({ type: 'goal' }) } : null
    default: return null
  }
}

// ───────────────────────────── shell

export function AppShell() {
  useAutoUpdate()
  return useWho().mustChoose ? <WhoScreen /> : <Shell />
}

function Shell() {
  const { can, backend } = useCompany()
  const who = useWho()
  const desktop = useDesktop()
  const online = useOnline()
  const loc = useLocation()
  const navTo = useNavigate()
  const unread = useUnread()
  const badges = useBadges(unread)
  const [collapsed, setCollapsed] = useLocalState('cos.sidebar.collapsed', false)
  const [params, setParams] = useSearchParams()
  const located = locate(loc)

  const visible = useMemo(() => sections.map((s) => visibleSection(s, can)).filter((s) => s.groups.length), [can])
  const [shown, setShown] = useState<SectionKey>(located?.section.key ?? 'work')
  useEffect(() => {
    if (located) setShown(located.section.key)
  }, [located?.section.key]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (located) rememberPlace(located.section.key, loc.pathname, loc.search)
  }, [loc.pathname, loc.search]) // eslint-disable-line react-hooks/exhaustive-deps

  // shortcuts from the installed app icon: /?add=income, /ideas?record=1
  useEffect(() => {
    const add = params.get('add')
    const record = params.get('record')
    if (!add && !record) return
    if (add && can('finance.edit')) quick.open({ type: 'txn', kind: add as 'income' })
    if (record && can('ideas.edit')) quick.open({ type: 'idea', voice: true })
    params.delete('add')
    params.delete('record')
    setParams(params, { replace: true })
  }, [params, setParams, can])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        quick.open({ type: 'search' })
      } else if (!typing && e.key === '/') {
        e.preventDefault()
        quick.open({ type: 'search' })
      } else if (!typing && e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey) {
        quick.open({ type: 'menu' })
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  // Tell people once, on each device, that holding an option explains it.
  useEffect(() => {
    if (localStorage.getItem('cos.help.hinted')) return
    const t = setTimeout(() => {
      toast('Kisi bhi option ko 2 second daba kar rakhein', { description: 'Us option ki asaan wazahat khul jayegi.', duration: 9000 })
      localStorage.setItem('cos.help.hinted', '1')
    }, 2500)
    return () => clearTimeout(t)
  }, [])

  // On a phone the drawer closes once a page is chosen. Not on first load (the app opens on the
  // menu), and not when a page only tidies its own address (a replace).
  const navType = useNavigationType()
  const lastKey = useRef(loc.key)
  useEffect(() => {
    if (lastKey.current === loc.key) return
    lastKey.current = loc.key
    if (navType !== 'REPLACE') drawer.close()
  }, [loc.key]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (key: SectionKey) => {
    const s = visible.find((x) => x.key === key)
    if (!s) return
    if (!desktop) {
      setShown(key)
      return
    }
    if (key === located?.section.key) {
      setCollapsed(!collapsed)
      return
    }
    setCollapsed(false)
    const last = lastPlace(key)
    navTo(last && locate(new URL(last, 'http://x'))?.section.key === key ? last : firstItem(s).to)
  }

  const shownSection = visible.find((s) => s.key === shown) ?? visible.find((s) => s.key === 'work') ?? visible[0]
  const rail = <Rail visible={visible} active={desktop ? located?.section.key : shown} onPick={pick} badges={badges} />
  const panel = (
    <NavPanel
      section={shownSection}
      located={located}
      badges={badges}
      footer={
        <>
          <PushCard />
          <UserBar local={backend.mode === 'local'} onCollapse={desktop ? () => setCollapsed(true) : undefined} name={who.name} color={who.color} />
        </>
      }
    />
  )

  return (
    <div className="min-h-dvh md:flex">
      {desktop && (
        <>
          <div className="sticky top-0 h-dvh shrink-0">{rail}</div>
          {!collapsed && <aside className="sticky top-0 flex h-dvh w-[264px] shrink-0 border-r border-rule">{panel}</aside>}
          {collapsed && (
            <button type="button" onClick={() => setCollapsed(false)} aria-label="Show the menu list" data-help="common.expand"
              className="fixed bottom-4 left-[88px] z-30 inline-flex size-9 items-center justify-center rounded-lg bg-sheet text-slate shadow-lift hover:text-ink">
              <PanelLeftOpen className="size-4" />
            </button>
          )}
        </>
      )}

      <div className="min-w-0 flex-1">
        {!online && (
          <div className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-saffron px-4 py-1.5 text-sm font-medium text-white dark:text-paper">
            <WifiOff className="size-4" /> You're offline. Showing what was last loaded.
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          <div key={loc.pathname.split('/').slice(0, 3).join('/')}>
            <Outlet />
          </div>
        </AnimatePresence>
      </div>

      {!desktop && (
        <MobileDrawer>
          {rail}
          {panel}
        </MobileDrawer>
      )}
      {!desktop && FAB_PAGES.test(loc.pathname) && <Fab />}
      <QuickHost />
      <CommandPalette />
      <HelpHost />
      <PushAsk />
      <ScrollRestoration />
    </div>
  )
}

// ───────────────────────────── rail

const toneFill: Record<NavSection['tone'], string> = {
  ink: 'bg-ink text-on-ink',
  indigo: 'bg-indigo text-on-ink',
  rupee: 'bg-rupee text-on-ink',
  saffron: 'bg-saffron text-on-ink',
  plum: 'bg-plum text-on-ink',
}
const toneText: Record<NavSection['tone'], string> = {
  ink: 'text-ink',
  indigo: 'text-indigo',
  rupee: 'text-rupee',
  saffron: 'text-saffron',
  plum: 'text-plum',
}

function Rail({ visible, active, onPick, badges }: { visible: NavSection[]; active?: SectionKey; onPick: (k: SectionKey) => void; badges: Badges }) {
  const who = useWho()
  const inbox = visible.find((s) => s.key === 'inbox')
  const settings = visible.find((s) => s.key === 'settings')
  const main = mainSections.map((k) => visible.find((s) => s.key === k)).filter((s): s is NavSection => !!s)
  const btn = (s: NavSection, avatar?: ReactNode) => (
    <RailButton key={s.key} s={s} active={active === s.key} badge={s.key === 'inbox' ? badges.unread ?? 0 : sectionBadge(s, badges)} onPick={onPick} avatar={avatar} />
  )
  return (
    <nav aria-label="Sections" className="no-scrollbar flex h-full w-[76px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-rail pb-3"
      style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
      {inbox && btn(inbox)}
      <span aria-hidden className="my-0.5 h-0.5 w-8 shrink-0 rounded-full bg-rule-strong" />
      {main.map((s) => btn(s))}
      <span aria-hidden className="my-0.5 h-0.5 w-8 shrink-0 rounded-full bg-rule-strong" />
      <RailAction label="New" help="common.new" onClick={() => quick.open({ type: 'menu' })} className="text-rupee hover:bg-rupee hover:text-on-ink">
        <Plus className="size-6" />
      </RailAction>
      <RailAction label="Search" help="common.search" onClick={() => quick.open({ type: 'search' })} className="text-slate hover:bg-ink hover:text-on-ink">
        <Search className="size-[21px]" />
      </RailAction>
      <div className="mt-auto pt-2">
        {settings && btn(settings, <Avatar name={who.name} color={who.color} size={48} />)}
      </div>
    </nav>
  )
}

function RailButton({ s, active, badge, onPick, avatar }: { s: NavSection; active: boolean; badge: number; onPick: (k: SectionKey) => void; avatar?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => onPick(s.key)}
      data-help={s.help}
      aria-current={active ? 'true' : undefined}
      aria-label={badge > 0 ? `${s.label}, ${badge} need attention` : s.label}
      className="group relative flex w-full shrink-0 flex-col items-center gap-1 outline-none"
    >
      <span aria-hidden className={cn(
        'absolute top-6 left-0 w-1 -translate-y-1/2 rounded-r-full bg-ink transition-all duration-200',
        active ? 'h-10' : badge ? 'h-2 group-hover:h-5' : 'h-0 group-hover:h-5',
      )} />
      <span className={cn(
        'relative flex size-12 items-center justify-center transition-all duration-200 group-focus-visible:ring-2 group-focus-visible:ring-indigo',
        avatar ? (active ? 'rounded-2xl ring-2 ring-ink ring-offset-2 ring-offset-rail' : 'rounded-full') : active ? cn('rounded-2xl', toneFill[s.tone]) : cn('rounded-3xl bg-sheet group-hover:rounded-2xl', toneText[s.tone]),
      )}>
        {avatar ?? <s.icon className="size-[22px]" />}
        {badge !== 0 && <Badge value={badge} className="absolute -right-1 -bottom-1 ring-[3px] ring-rail" />}
      </span>
      <span className={cn('max-w-full truncate px-1 text-[10.5px] leading-3 font-medium', active ? 'text-ink' : 'text-slate')}>{s.label}</span>
    </button>
  )
}

function RailAction({ label, help, onClick, className, children }: { label: string; help: string; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} data-help={help} aria-label={label} className="group flex w-full shrink-0 flex-col items-center gap-1 outline-none">
      <span className={cn('flex size-12 items-center justify-center rounded-3xl bg-sheet transition-all duration-200 group-hover:rounded-2xl group-focus-visible:ring-2 group-focus-visible:ring-indigo', className)}>
        {children}
      </span>
      <span className="text-[10.5px] leading-3 font-medium text-slate">{label}</span>
    </button>
  )
}

function Badge({ value, className }: { value: number; className?: string }) {
  if (value < 0) return <span aria-hidden className={cn('size-3 rounded-full bg-khata', className)} />
  return (
    <span className={cn('num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-khata px-1 text-[11px] font-bold text-white', className)}>
      {value > 99 ? '99+' : value}
    </span>
  )
}

// ───────────────────────────── list of pages

function NavPanel({ section, located, badges, footer }: { section: NavSection; located: Located | null; badges: Badges; footer: ReactNode }) {
  const { can } = useCompany()
  const action = sectionAction(section.key, can)
  const here = located?.section.key === section.key ? located : null
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-panel">
      <div className="safe-top shrink-0 border-b border-rule">
        <div className="flex h-14 items-center gap-2 pr-2 pl-4">
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight" data-help={section.help}>{section.label}</h2>
          {action && (
            <button type="button" onClick={action.run} aria-label={action.label} data-help={action.help}
              className="inline-flex size-9 items-center justify-center rounded-lg text-slate hover:bg-sheet hover:text-ink">
              <Plus className="size-5" />
            </button>
          )}
        </div>
      </div>
      <div className="shrink-0 px-3 pt-3">
        <button type="button" onClick={() => quick.open({ type: 'search' })} data-help="common.search"
          className="flex h-9 w-full items-center gap-2 rounded-lg bg-rail px-3 text-left text-sm text-faint transition-colors hover:text-slate">
          <span className="min-w-0 flex-1 truncate">Search or jump to…</span>
          <Search className="size-4 shrink-0" />
        </button>
      </div>
      <nav aria-label={section.label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
        {section.groups.map((g, gi) => (
          <div key={gi} className="pt-4">
            {g.title && <h3 className="px-2.5 pb-1.5 text-xs font-semibold text-faint">{g.title}</h3>}
            <ul className="flex flex-col gap-0.5">
              {g.items.map((item) => (
                <NavRow key={item.key} item={item} here={here?.item.key === item.key ? here : null} badge={itemBadge(item, badges)} />
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {footer}
    </div>
  )
}

function NavRow({ item, here, badge }: { item: NavItem; here: Located | null; badge: number }) {
  const active = !!here
  const kids = item.children
  return (
    <li>
      <Link
        to={item.to}
        onClick={drawer.close}
        data-help={item.help}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex h-10 items-center gap-3 rounded-lg px-2.5 text-[15px] transition-colors',
          active ? 'bg-sheet font-medium text-ink shadow-sm' : 'text-slate hover:bg-sheet/60 hover:text-ink',
        )}
      >
        <item.icon className={cn('size-[18px] shrink-0', active ? 'text-ink' : 'text-faint')} />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {badge !== 0 && <Badge value={badge} />}
      </Link>
      {active && kids && (
        <ul className="mt-0.5 mb-1 ml-[19px]">
          {kids.map((c, i) => {
            const on = here.child?.key === c.key
            return (
              <li key={c.key} className="relative pl-5">
                <span aria-hidden className="absolute top-0 left-0 h-[18px] w-3.5 rounded-bl-lg border-b-[1.5px] border-l-[1.5px] border-rule-strong" />
                {i < kids.length - 1 && <span aria-hidden className="absolute inset-y-0 left-0 border-l-[1.5px] border-rule-strong" />}
                <Link
                  to={c.to}
                  onClick={drawer.close}
                  data-help={c.help}
                  aria-current={on ? 'page' : undefined}
                  className={cn('flex h-9 items-center rounded-md px-2.5 text-sm transition-colors', on ? 'bg-sheet font-medium text-ink' : 'text-slate hover:bg-sheet/60 hover:text-ink')}
                >
                  {c.label}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}

function UserBar({ name, color, local, onCollapse }: { name: string; color: string | null; local: boolean; onCollapse?: () => void }) {
  const { choices, canChoose } = useWho()
  const [choosing, setChoosing] = useState(false)
  return (
    <div className="flex shrink-0 items-center gap-2.5 border-t border-rule bg-rail/50 px-3 pt-2.5" style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}>
      <button type="button" disabled={!canChoose} onClick={() => setChoosing(true)} data-help="common.owner" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left">
        <Avatar name={name} color={color} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="flex items-center gap-1 text-xs text-faint">
            {local ? <HardDrive className="size-3" /> : <Cloud className="size-3" />}
            {local ? 'On this device' : 'Synced'}
          </span>
        </span>
      </button>
      <Sheet open={choosing} onOpenChange={setChoosing} title="Aap kaun hain?">
        <WhoList choices={choices} onPick={() => setChoosing(false)} />
      </Sheet>
      <Link to="/settings/me" onClick={drawer.close} aria-label="Settings" data-help="nav.settings" className="inline-flex size-9 items-center justify-center rounded-lg text-slate hover:bg-sheet hover:text-ink">
        <Settings className="size-[18px]" />
      </Link>
      {onCollapse && (
        <button type="button" onClick={onCollapse} aria-label="Hide the menu list" data-help="common.collapse" className="inline-flex size-9 items-center justify-center rounded-lg text-slate hover:bg-sheet hover:text-ink">
          <PanelLeftClose className="size-[18px]" />
        </button>
      )}
    </div>
  )
}

// ───────────────────────────── phone drawer

/** Slides in from the left like Discord's. Swipe from the left edge to open, swipe it away to close. */
function MobileDrawer({ children }: { children: ReactNode }) {
  const open = useDrawerOpen()
  const [w, setW] = useState(() => Math.min(innerWidth - 48, 440))
  const x = useMotionValue(open ? 0 : -w)
  const overlay = useTransform(x, [-w, 0], [0, 1])
  const controls = useDragControls()
  const spring = { type: 'spring', bounce: 0, duration: 0.3 } as const

  useEffect(() => {
    const f = () => setW(Math.min(innerWidth - 48, 440))
    addEventListener('resize', f)
    return () => removeEventListener('resize', f)
  }, [])
  useEffect(() => {
    const a = animate(x, open ? 0 : -w, spring)
    return () => a.stop()
  }, [open, w]) // eslint-disable-line react-hooks/exhaustive-deps
  // the page behind doesn't scroll while the menu is open
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && drawer.close()
    addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <>
      {!open && (
        <div aria-hidden className="fixed bottom-0 left-0 z-40 w-3" style={{ top: 'calc(env(safe-area-inset-top) + 56px)', touchAction: 'pan-y' }}
          onPointerDown={(e) => controls.start(e)} />
      )}
      <motion.div aria-hidden className="fixed inset-0 z-40 bg-[rgb(13_19_34/0.5)]" style={{ opacity: overlay, pointerEvents: open ? 'auto' : 'none' }} onClick={drawer.close} />
      <motion.div
        role="dialog"
        data-drawer
        aria-label="Menu"
        aria-modal={open || undefined}
        inert={!open || undefined}
        className="fixed inset-y-0 left-0 z-50 flex overflow-hidden rounded-r-2xl shadow-lift"
        style={{ x, width: w }}
        drag="x"
        dragControls={controls}
        dragConstraints={{ left: -w, right: 0 }}
        dragElastic={0}
        dragMomentum={false}
        onDragEnd={(_, info) => {
          const keep = info.velocity.x > 400 || (info.velocity.x > -400 && x.get() > -w / 2)
          animate(x, keep ? 0 : -w, spring)
          if (keep) drawer.open()
          else drawer.close()
        }}
      >
        {children}
      </motion.div>
    </>
  )
}

// ───────────────────────────── + button

/** Tap for the New menu. Press and hold to start a voice idea straight away. */
// The + button sits over content, so it only shows on list pages, not on detail pages or forms.
const FAB_PAGES = /^\/(money\/(history|accounts|owners|distributions|loans|bills)|projects(\/(clients|products))?|ideas|plan\/(tasks|meetings|goals|calendar|decisions|docs))\/?$/

function Fab() {
  const { can } = useCompany()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const held = useRef(false)
  const [pressing, setPressing] = useState(false)
  const voice = can('ideas.edit')
  const start = () => {
    held.current = false
    setPressing(true)
    if (!voice) return
    timer.current = setTimeout(() => {
      held.current = true
      setPressing(false)
      navigator.vibrate?.(15)
      quick.open({ type: 'idea', voice: true })
    }, 450)
  }
  const end = () => {
    clearTimeout(timer.current)
    setPressing(false)
    if (!held.current) quick.open({ type: 'menu' })
  }
  return (
    <motion.button
      type="button"
      aria-label="New. Press and hold to record a voice idea."
      onPointerDown={start}
      onPointerUp={end}
      onPointerLeave={() => { clearTimeout(timer.current); setPressing(false) }}
      onContextMenu={(e) => e.preventDefault()}
      animate={{ scale: pressing ? 0.92 : 1 }}
      className="fixed right-4 z-30 flex size-14 items-center justify-center rounded-2xl bg-ink text-on-ink shadow-lift select-none"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 20px)', WebkitTouchCallout: 'none' }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {pressing && voice ? (
          <motion.span key="mic" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}><Mic className="size-6" /></motion.span>
        ) : (
          <motion.span key="plus" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}><Plus className="size-6" /></motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}
