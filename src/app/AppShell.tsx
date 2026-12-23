import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams, ScrollRestoration } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, CalendarDays, FolderKanban, Home, Lightbulb, Mic, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Wallet, WifiOff, HardDrive } from 'lucide-react'
import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { cn } from '@/lib/cn'
import { call, useApi } from '@/lib/api'
import { useQueryClient } from '@tanstack/react-query'
import { useCompany } from '@/lib/session'
import { useDesktop, useLocalState, useOnline } from '@/lib/hooks'
import type { Notification } from '@/lib/types'
import { Avatar } from '@/components/ui/bits'
import { Logo } from './Splash'
import { quick } from './quick'
import { QuickHost } from './QuickHost'
import { CommandPalette } from './CommandPalette'

const nav = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/money', label: 'Money', icon: Wallet, perm: 'finance.view' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, perm: 'projects.view' },
  { to: '/ideas', label: 'Ideas', icon: Lightbulb, perm: 'ideas.view' },
  { to: '/plan', label: 'Plan', icon: CalendarDays, perm: 'plan.view' },
]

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

function useSwUpdate() {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({ immediate: true })
  useEffect(() => {
    if (needRefresh) {
      toast('A new version of Company OS is ready', { duration: Infinity, action: { label: 'Reload', onClick: () => updateServiceWorker(true) } })
    }
  }, [needRefresh, updateServiceWorker])
}

export function AppShell() {
  const { company, me, can, backend } = useCompany()
  const desktop = useDesktop()
  const online = useOnline()
  const unread = useUnread()
  const [collapsed, setCollapsed] = useLocalState('cos.sidebar.collapsed', false)
  const [params, setParams] = useSearchParams()
  const loc = useLocation()
  useSwUpdate()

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

  const items = nav.filter((n) => !n.perm || can(n.perm))

  return (
    <div className="min-h-dvh md:flex">
      {desktop && (
        <aside className={cn('sticky top-0 flex h-dvh shrink-0 flex-col border-r border-rule bg-paper transition-[width] duration-200', collapsed ? 'w-[72px]' : 'w-60')}>
          <div className={cn('flex h-16 items-center gap-2.5', collapsed ? 'justify-center' : 'px-5')}>
            <Logo size={28} />
            {!collapsed && <span className="truncate font-semibold tracking-tight">{company.name}</span>}
          </div>
          <div className={cn('px-3', collapsed && 'px-2')}>
            <button
              type="button"
              onClick={() => quick.open({ type: 'menu' })}
              className={cn('flex h-10 w-full items-center gap-2 rounded-lg bg-ink font-medium text-on-ink transition-opacity hover:opacity-90', collapsed ? 'justify-center' : 'px-3')}
              title="New (N)"
            >
              <Plus className="size-[18px]" />
              {!collapsed && <span>New</span>}
            </button>
            <button
              type="button"
              onClick={() => quick.open({ type: 'search' })}
              className={cn('mt-2 flex h-10 w-full items-center gap-2 rounded-lg text-slate hover:bg-sunk hover:text-ink', collapsed ? 'justify-center' : 'px-3')}
              title="Search (Ctrl K)"
            >
              <Search className="size-[18px]" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Search</span>
                  <kbd className="rounded border border-rule px-1.5 text-2xs text-faint">Ctrl K</kbd>
                </>
              )}
            </button>
          </div>
          <nav className={cn('mt-4 flex flex-col gap-0.5', collapsed ? 'px-2' : 'px-3')}>
            {items.map((n) => <SideLink key={n.to} {...n} collapsed={collapsed} />)}
          </nav>
          <div className={cn('mt-auto flex flex-col gap-0.5 pb-4', collapsed ? 'px-2' : 'px-3')}>
            <SideLink to="/notifications" label="Notifications" icon={Bell} collapsed={collapsed} badge={unread} />
            <SideLink to="/settings" label="Settings" icon={Settings} collapsed={collapsed} />
            <div className={cn('mt-3 flex items-center gap-2.5 rounded-lg py-2', collapsed ? 'justify-center' : 'px-2')}>
              <Avatar name={me.full_name} color={me.color} size={30} />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{me.full_name}</div>
                  <div className="flex items-center gap-1 truncate text-xs text-faint">
                    {backend.mode === 'local' && <HardDrive className="size-3" />}
                    {backend.mode === 'local' ? 'On this device' : 'Synced'}
                  </div>
                </div>
              )}
              <button type="button" onClick={() => setCollapsed(!collapsed)} className="inline-flex size-8 items-center justify-center rounded-md text-faint hover:bg-sunk hover:text-ink" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
                {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
              </button>
            </div>
          </div>
        </aside>
      )}

      <div className="min-w-0 flex-1">
        {!online && (
          <div className="sticky top-0 z-30 flex items-center justify-center gap-2 bg-saffron px-4 py-1.5 text-sm font-medium text-white dark:text-paper">
            <WifiOff className="size-4" /> You're offline. Showing what was last loaded.
          </div>
        )}
        {!desktop && <MobileTop unread={unread} />}
        <AnimatePresence mode="wait" initial={false}>
          <div key={loc.pathname.split('/').slice(0, 3).join('/')}>
            <Outlet />
          </div>
        </AnimatePresence>
      </div>

      {!desktop && <MobileNav items={items} />}
      {!desktop && FAB_PAGES.test(loc.pathname) && <Fab />}
      <QuickHost />
      <CommandPalette />
      <ScrollRestoration />
    </div>
  )
}

function SideLink({ to, label, icon: Icon, end, collapsed, badge }: { to: string; label: string; icon: typeof Home; end?: boolean; collapsed: boolean; badge?: number }) {
  return (
    <NavLink
      to={to}
      end={end}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        cn(
          'relative flex h-10 items-center gap-2.5 rounded-lg text-base transition-colors',
          collapsed ? 'justify-center' : 'px-3',
          isActive ? 'bg-sheet font-medium text-ink shadow-sm' : 'text-slate hover:bg-sunk hover:text-ink',
        )
      }
    >
      <Icon className="size-[18px]" />
      {!collapsed && <span className="flex-1">{label}</span>}
      {!!badge && (
        <span className={cn('num rounded-full bg-khata px-1.5 text-2xs leading-4 font-semibold text-white', collapsed && 'absolute top-1.5 right-2')}>{badge > 99 ? '99+' : badge}</span>
      )}
    </NavLink>
  )
}

function MobileTop({ unread }: { unread: number }) {
  const { company, me } = useCompany()
  const navTo = useNavigate()
  return (
    <div className="safe-top sticky top-0 z-30 border-b border-rule/70 bg-paper/85 backdrop-blur-md">
      <div className="flex h-12 items-center gap-1 pr-2 pl-4">
        <Logo size={22} />
        <span className="ml-2 min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">{company.name}</span>
        <button type="button" aria-label="Search" onClick={() => quick.open({ type: 'search' })} className="inline-flex size-10 items-center justify-center rounded-lg text-slate">
          <Search className="size-5" />
        </button>
        <button type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => navTo('/notifications')} className="relative inline-flex size-10 items-center justify-center rounded-lg text-slate">
          <Bell className="size-5" />
          {unread > 0 && <span className="absolute top-2 right-2 size-2 rounded-full bg-khata ring-2 ring-paper" />}
        </button>
        <button type="button" aria-label="Settings" onClick={() => navTo('/settings')} className="inline-flex size-10 items-center justify-center">
          <Avatar name={me.full_name} color={me.color} size={28} />
        </button>
      </div>
    </div>
  )
}

function MobileNav({ items }: { items: typeof nav }) {
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper/92 backdrop-blur-md" aria-label="Main">
      <div className="flex h-16 items-stretch">
        {items.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="flex flex-1 flex-col items-center justify-center gap-1">
            {({ isActive }) => (
              <>
                <span className="relative flex h-7 w-12 items-center justify-center">
                  {isActive && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }} />}
                  <n.icon className={cn('relative size-[19px]', isActive ? 'text-on-ink' : 'text-slate')} />
                </span>
                <span className={cn('text-2xs', isActive ? 'font-semibold text-ink' : 'text-slate')}>{n.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** Tap for the New menu. Press and hold to start a voice idea straight away. */
// The + button sits over content, so it only shows on list pages, not on detail pages or forms.
const FAB_PAGES = /^\/(money(\/(history|loans|bills))?|projects(\/clients)?|ideas|plan(\/(tasks|meetings|goals|calendar|decisions))?)?\/?$/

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
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 76px)', WebkitTouchCallout: 'none' }}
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

export function SubNav({ links }: { links: { to: string; label: ReactNode; end?: boolean; hidden?: boolean }[] }) {
  return (
    <nav className="no-scrollbar -mx-4 mb-5 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
      {links.filter((l) => !l.hidden).map((l) => (
        <NavLink
          key={l.to}
          to={l.to}
          end={l.end}
          className={({ isActive }) =>
            cn('flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-medium transition-colors', isActive ? 'bg-ink text-on-ink' : 'text-slate hover:bg-sunk hover:text-ink')
          }
        >
          {l.label}
        </NavLink>
      ))}
    </nav>
  )
}
