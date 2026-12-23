import { useNavigate } from 'react-router'
import { FileText } from 'lucide-react'
import { useApi, useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { useLocalState } from '@/lib/hooks'
import { ago } from '@/lib/dates'
import type { Doc } from '@/lib/types'
import { Page, PageHeader } from '@/components/ui/page'
import { Button } from '@/components/ui/button'
import { Chip, Empty, RowsSkeleton, Segmented } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { docKinds, PlanNav } from './shared'

export default function Docs() {
  const nav = useNavigate()
  const { can } = useCompany()
  const [kind, setKind] = useLocalState<Doc['kind'] | 'all'>('cos.docs.kind', 'all')
  const list = useApi<Doc[]>('list_docs', kind === 'all' ? {} : { kind })
  const create = useAction<Doc>('save_doc', { onSuccess: (d) => nav(`/plan/docs/${d.id}?edit=1`) })
  const newDoc = (k: Doc['kind']) => create.mutate({ title: `New ${docKinds[k].label.toLowerCase()}`, kind: k, status: 'draft', body: docKinds[k].template })
  return (
    <Page>
      <PageHeader title="Plans and docs" sub="Strategies, roadmaps, product plans and how-tos, written together."
        actions={can('plan.edit') && (
          <Menu trigger={<Button variant="primary" loading={create.isPending}>New</Button>}
            items={(Object.keys(docKinds) as Doc['kind'][]).map((k) => ({ label: docKinds[k].label, onSelect: () => newDoc(k) }))} />
        )} />
      <PlanNav />
      <Segmented className="mb-4" value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, ...(Object.keys(docKinds) as Doc['kind'][]).map((k) => ({ value: k, label: docKinds[k].label }))]} />
      {list.isPending ? <RowsSkeleton /> : !list.data?.length ? (
        <Empty icon={<FileText />} title="Nothing written yet" action={can('plan.edit') && <Button variant="primary" onClick={() => newDoc('strategy')}>Start a strategy</Button>}>
          Write down where the business is going, so both of you are working from the same plan.
        </Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.data.map((d) => (
            <li key={d.id}>
              <button type="button" onClick={() => nav(`/plan/docs/${d.id}`)} className="flex h-full w-full flex-col gap-2 rounded-2xl bg-sheet p-4 text-left shadow-[0_1px_0_var(--rule)] hover:shadow-md">
                <div className="flex items-center gap-2">
                  <Chip>{docKinds[d.kind].label}</Chip>
                  {d.status !== 'active' && <Chip tone={d.status === 'draft' ? 'warn' : 'neutral'}>{d.status === 'draft' ? 'Draft' : 'Archived'}</Chip>}
                </div>
                <p className="text-[17px] font-semibold">{d.title}</p>
                {d.excerpt && <p dir="auto" className="line-clamp-2 text-sm text-slate">{d.excerpt}</p>}
                <p className="mt-auto text-xs text-faint">Edited {ago(d.updated_at)}{d.updated_by_name ? ` by ${d.updated_by_name}` : ''}</p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
