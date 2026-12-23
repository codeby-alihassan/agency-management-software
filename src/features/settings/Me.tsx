import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { Avatar, Panel, Section, Segmented } from '@/components/ui/bits'
import { useConfirm } from '@/components/ui/confirm'
import { cn } from '@/lib/cn'
import { loginName } from '@/lib/login'
import { PasswordForm } from '@/features/auth/ChangePassword'
import { swatches } from './shared'

type Theme = 'light' | 'dark' | 'system'

function applyTheme(t: Theme) {
  if (t === 'system') localStorage.removeItem('cos.theme')
  else localStorage.setItem('cos.theme', t)
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
}

export default function Me() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const { me, members, backend, roles } = useCompany()
  const [f, setF] = useState({ full_name: me.full_name, title: me.title ?? '', phone: me.phone ?? '', color: me.color })
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('cos.theme') as Theme | null) ?? 'system')
  const save = useAction('save_member', { success: 'Profile saved' })
  const role = roles.find((r) => r.id === me.role_id)
  const others = members.filter((m) => m.id !== me.id && m.email && m.status !== 'disabled')

  async function switchTo(email: string, name: string) {
    if (!(await confirm({ title: `Use the app as ${name}?`, body: 'Use this when your partner wants to approve, listen or add something on this device. Switch back from My profile when they’re done.', confirm: `Switch to ${name.split(' ')[0]}` }))) return
    await backend.auth.switchTo?.(email)
    // reset (not clear) so everything on screen fetches again as the new person
    await qc.resetQueries()
    nav('/')
  }

  return (
    <div className="flex flex-col gap-8">
      <Section title="My profile" sub={[loginName(me.email), role && `Role: ${role.name}`].filter(Boolean).join(' · ')}>
        <Panel className="flex flex-col gap-4 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={f.full_name || '?'} color={f.color} size={52} />
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
              {swatches.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={f.color === c} aria-label={c} onClick={() => setF({ ...f, color: c })}
                  className={cn('size-7 rounded-full ring-offset-2 ring-offset-sheet', f.color === c && 'ring-2 ring-ink')} style={{ background: c }} />
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Full name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
            <Input label="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Co-founder, CTO" />
            <Input label="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" />
          </div>
          <Button variant="primary" className="self-start" loading={save.isPending} disabled={!f.full_name.trim()}
            onClick={() => save.mutate({ id: me.id, version: me.version, full_name: f.full_name.trim(), title: f.title || null, phone: f.phone || null, color: f.color })}>
            Save profile
          </Button>
        </Panel>
      </Section>

      {backend.mode === 'cloud' && (
        <Section title="Password" sub="Change the password you sign in with.">
          <Panel className="p-5">
            <PasswordForm backend={backend} submitLabel="Change password" onDone={() => toast.success('Password changed')} />
          </Panel>
        </Section>
      )}

      <Section title="Theme">
        <Segmented className="self-start" value={theme} onChange={(t) => { setTheme(t); applyTheme(t) }}
          options={[{ value: 'system', label: 'Same as phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
      </Section>

      {backend.mode === 'local' && (
        <Section title="This device" sub="Everything is saved in this browser only. To use the app on both partners' phones, connect a Supabase project (see the README).">
          {others.length > 0 && (
            <Panel className="ledger overflow-hidden">
              {others.map((m) => (
                <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={m.full_name} color={m.color} size={32} />
                  <span className="min-w-0 flex-1"><span className="block font-medium">{m.full_name}</span><span className="block truncate text-sm text-slate">{loginName(m.email)}{m.status === 'invited' ? ' · not signed in yet' : ''}</span></span>
                  <Button size="sm" onClick={() => switchTo(m.email!, m.full_name)}>Switch to {m.full_name.split(' ')[0]}</Button>
                </div>
              ))}
            </Panel>
          )}
        </Section>
      )}

      <div>
        <Button variant="quiet" onClick={async () => { if (await confirm({ title: 'Sign out?', confirm: 'Sign out' })) { await backend.auth.signOut(); await qc.resetQueries(); nav('/') } }}>Sign out</Button>
      </div>
    </div>
  )
}
