import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Bell, CheckCheck } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { call, useApi, useAction } from '@/lib/api'
import { pehle } from '@/lib/dates'
import { money } from '@/lib/money'
import type { Activity, Notification } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Empty, RowsSkeleton } from '@/components/ui/bits'
import { cn } from '@/lib/cn'
import { describe, personal, type Icon } from '../../../supabase/functions/push/message'

/** One change, drawn like a phone notification: picture, bold headline, what it is about, when. */
function Card({ icon, title, lines, at, unread }: { icon: Icon; title: string; lines: string[]; at: string; unread?: boolean }) {
  return (
    <>
      <img src={`/notify/${icon}.png`} alt="" width={42} height={42} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 font-semibold">{title}</span>
          <span className="shrink-0 text-xs text-faint">{pehle(at)}</span>
        </span>
        {lines.map((l, i) => <span key={i} dir="auto" className="line-clamp-2 block text-sm text-slate">{l}</span>)}
      </span>
      {unread && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-indigo" aria-label="Unread" />}
    </>
  )
}
const card = 'flex w-full items-start gap-3 rounded-[22px] bg-sheet px-3.5 py-3 text-left shadow-(--shadow) transition-transform active:scale-[0.98]'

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
      <div className="flex flex-col gap-2">
        {items.map((n) => {
          const p = personal(n)
          return (
            <button key={n.id} type="button" onClick={() => open(n)} data-help="inbox.notification" className={cn(card, n.read_at && 'opacity-75')}>
              <Card icon={p.icon} title={p.title} lines={p.body.split('\n').filter(Boolean)} at={n.created_at} unread={!n.read_at} />
            </button>
          )
        })}
      </div>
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
      <div className="flex flex-col gap-2">
        {items.map((a) => {
          const d = describe(a)
          return (
            <Link key={a.id} to={a.link || '#'} data-help="inbox.activity" className={card}>
              <Card icon={d.icon} title={a.amount == null ? d.head : `${d.head}: ${money(a.amount)}`} lines={[a.title ?? '', d.by].filter(Boolean)} at={a.at} />
            </Link>
          )
        })}
      </div>
      {q.hasNextPage && <Button block loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} data-help="inbox.show_older">Show older</Button>}
    </div>
  )
}
