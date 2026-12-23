import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { format, parseISO } from 'date-fns'
import { Gavel, Search } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useDebounced } from '@/lib/hooks'
import { day, today } from '@/lib/dates'
import type { Decision } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Empty, Panel, RowsSkeleton } from '@/components/ui/bits'
import { PlanNav } from './shared'

/** Everything the partners agreed on, newest first, searchable. */
export default function Decisions() {
  const { can } = useCompany()
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 250)
  const list = useApi<Decision[]>('list_decisions', { q: q || null })
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const add = useAction('save_decision', { success: 'Decision recorded', onSuccess: () => { setTitle(''); setDetails('') } })
  const months = useMemo(() => {
    const by = new Map<string, Decision[]>()
    for (const d of list.data ?? []) {
      const k = d.decided_on.slice(0, 7)
      by.set(k, [...(by.get(k) ?? []), d])
    }
    return [...by.entries()]
  }, [list.data])
  return (
    <Page>
      <PageHeader title="Decisions" sub="What you agreed on, and when." />
      <PlanNav />
      {can('plan.edit') && (
        <Panel className="mb-5 p-4">
          <div className="flex items-center gap-3">
            <Gavel className="size-4 shrink-0 text-faint" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="We decided to…" aria-label="Decision"
              className="h-10 flex-1 bg-transparent text-[17px] placeholder:text-faint focus:outline-none" />
          </div>
          {title.trim() && (
            <div className="mt-2 flex flex-col gap-2 pl-7">
              <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={2} placeholder="Why, and any conditions (optional)"
                className="rounded-lg border border-rule-strong bg-sheet px-3 py-2 placeholder:text-faint focus:border-indigo focus:outline-none" />
              <button type="button" disabled={add.isPending} onClick={() => add.mutate({ title: title.trim(), details: details.trim() || null, decided_on: today() })}
                className="h-10 self-end rounded-lg bg-ink px-4 font-medium text-on-ink">Record decision</button>
            </div>
          )}
        </Panel>
      )}
      <div className="relative mb-4">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search decisions"
          className="h-10 w-full rounded-lg border border-rule-strong bg-sheet pr-3 pl-9 placeholder:text-faint focus:border-indigo focus:outline-none" />
      </div>
      {list.isPending ? <RowsSkeleton /> : months.length === 0 ? (
        <Empty icon={<Gavel />} title={q ? 'No decision matches that' : 'No decisions yet'}>{!q && 'Record what you agree on in meetings or here, so it’s never "I thought we said…".'}</Empty>
      ) : (
        <div className="flex flex-col gap-6">
          {months.map(([k, items]) => (
            <section key={k}>
              <h3 className="mb-2 px-1 text-sm font-semibold">{format(parseISO(`${k}-01`), 'MMMM yyyy')}</h3>
              <Panel className="ledger overflow-hidden">
                {items.map((d) => (
                  <div key={d.id} className="flex gap-3 px-4 py-3">
                    <Gavel className="mt-1 size-4 shrink-0 text-indigo" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{d.title}</p>
                      {d.details && <p className="mt-0.5 whitespace-pre-wrap text-slate">{d.details}</p>}
                      <p className="mt-1 text-xs text-faint">
                        {day(d.decided_on)}{d.created_by_name ? ` · ${d.created_by_name}` : ''}
                        {d.meeting_title && <> · <Link to={`/plan/meetings/${d.meeting_id}`} className="underline">{d.meeting_title}</Link></>}
                      </p>
                    </div>
                  </div>
                ))}
              </Panel>
            </section>
          ))}
        </div>
      )}
    </Page>
  )
}
