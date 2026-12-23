import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Bell, CheckCheck } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { call, useApi, useAction } from '@/lib/api'
import { ago } from '@/lib/dates'
import { money } from '@/lib/money'
import type { Activity, Notification } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Avatar, Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { activityText } from './shared'

/**
 * Two pages at one address: /notifications is what is meant for you, ?tab=activity is everything
 * that changed in the company. The menu switches between them, so the page has no tabs of its own.
 */
const tabs = {
  mine: { title: 'For me', sub: 'Tasks given to you, replies, voice notes and approvals.' },
  activity: { title: 'Everything that changed', sub: 'Every entry, idea, task and decision, with who did it.' },
}

export default function Notifications() {
  const [params] = useSearchParams()
  const tab = params.get('tab') === 'activity' ? 'activity' : 'mine'
  return (
    <Page width="narrow">
      <PageHeader title={tabs[tab].title} sub={tabs[tab].sub} />
      {tab === 'mine' ? <Mine /> : <AllActivity />}
    </Page>
  )
}

function Mine() {
  const nav = useNavigate()
  const q = useApi<{ unread: number; items: Notification[] }>('notifications', { limit: 100 })
  const readAll = useAction('read_notifications', { silent: true })
  const open = (n: Notification) => {
    if (!n.read_at) readAll.mutate({ ids: [n.id] })
    if (n.link) nav(n.link)
  }
  if (q.isPending) return <RowsSkeleton />
  const items = q.data?.items ?? []
  if (!items.length) return <Empty icon={<Bell />} title="No notifications">You'll hear here when someone gives you a task, replies to you, records a voice note, or a profit split needs your approval.</Empty>
  const unread = q.data?.unread ?? 0
  return (
    <div className="flex flex-col gap-3">
      {unread > 0 && (
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-sm text-slate">{unread} unread</p>
          <Button size="sm" variant="quiet" icon={<CheckCheck className="size-4" />} loading={readAll.isPending} onClick={() => readAll.mutate({})} data-help="inbox.mark_all">
            Mark all as read
          </Button>
        </div>
      )}
      <Panel className="ledger overflow-hidden">
        {items.map((n) => (
          <button key={n.id} type="button" onClick={() => open(n)} data-help="inbox.notification"
            className={cn('flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-sunk/60', !n.read_at && 'bg-indigo-soft/40')}>
            <Avatar name={n.actor_name ?? '?'} color={n.actor_color} size={34} />
            <span className="min-w-0 flex-1">
              <span className={cn('block', !n.read_at && 'font-semibold')}>{n.title}</span>
              {n.body && <span dir="auto" className="line-clamp-2 block text-sm text-slate">{n.body}</span>}
              <span className="block text-xs text-faint">{ago(n.created_at)}</span>
            </span>
            {!n.read_at && <span className="mt-2 size-2 shrink-0 rounded-full bg-indigo" aria-label="Unread" />}
          </button>
        ))}
      </Panel>
    </div>
  )
}

function AllActivity() {
  const [size] = useState(30)
  const q = useInfiniteQuery({
    queryKey: ['activity', 'feed'],
    initialPageParam: null as number | null,
    queryFn: ({ pageParam }) => call<Activity[]>('activity', { limit: size, before: pageParam }),
    getNextPageParam: (last) => (last.length === size ? last[last.length - 1].id : undefined),
  })
  if (q.isPending) return <RowsSkeleton />
  const items = q.data?.pages.flat() ?? []
  if (!items.length) return <Empty title="Nothing has happened yet">Every entry, idea, task and decision shows up here, with who did it.</Empty>
  return (
    <div className="flex flex-col gap-4">
      <Panel className="ledger overflow-hidden">
        {items.map((a) => (
          <Link key={a.id} to={a.link || '#'} data-help="inbox.activity" className="flex items-start gap-3 px-4 py-3 hover:bg-sunk/60">
            <Avatar name={a.actor_name ?? '?'} color={a.actor_color} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-slate">{activityText(a)}</span>
              {a.title && <span dir="auto" className="block truncate font-medium">{a.title}</span>}
            </span>
            <span className="shrink-0 text-right">
              {a.amount != null && <span className="num block text-sm font-medium">{money(a.amount)}</span>}
              <span className="block text-xs text-faint">{ago(a.at)}</span>
            </span>
          </Link>
        ))}
      </Panel>
      {q.hasNextPage && <Button block loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} data-help="inbox.show_older">Show older</Button>}
    </div>
  )
}
