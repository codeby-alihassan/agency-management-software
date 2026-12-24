import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronRight, KeyRound, LogOut, Moon, Sun, SunMoon } from 'lucide-react'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { Avatar, ChoiceList, Panel, Section } from '@/components/ui/bits'
import { Sheet } from '@/components/ui/sheet'
import { useConfirm } from '@/components/ui/confirm'
import { cn } from '@/lib/cn'
import { loginName } from '@/lib/login'
import { turnOffPush } from '@/lib/push'
import { forgetActingOwner } from '@/lib/acting'
import { PasswordForm } from '@/features/auth/ChangePassword'
import { ActionRow, swatches } from './shared'

type Theme = 'light' | 'dark' | 'system'

const themes: { value: Theme; label: string; hint: string; icon: ReactNode; help: string }[] = [
  { value: 'light', label: 'Light', hint: 'Light background with dark text', icon: <Sun />, help: 'settings.theme.light' },
  { value: 'dark', label: 'Dark', hint: 'Dark background, easier on the eyes at night', icon: <Moon />, help: 'settings.theme.dark' },
  { value: 'system', label: 'Same as device', hint: 'Follows the setting on your phone or computer', icon: <SunMoon />, help: 'settings.theme.system' },
]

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
  const [changingPassword, setChangingPassword] = useState(false)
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

  async function signOut() {
    if (!(await confirm({ title: 'Sign out?', confirm: 'Sign out' }))) return
    await turnOffPush(backend).catch(() => {})
    await backend.auth.signOut()
    forgetActingOwner()
    await qc.resetQueries()
    nav('/')
  }

  return (
    <div className="flex flex-col gap-8">
      <Panel className="flex flex-col gap-5 p-5">
        <div className="flex items-center gap-4">
          <Avatar name={f.full_name || '?'} color={f.color} size={56} />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold tracking-tight">{f.full_name.trim() || 'Your name'}</p>
            <p className="truncate text-sm text-slate">{[loginName(me.email), role && `Role: ${role.name}`].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-slate">Colour</p>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Colour" data-help="settings.me.colour">
            {swatches.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={f.color === c} aria-label={c} onClick={() => setF({ ...f, color: c })}
                className={cn('size-8 rounded-full ring-offset-2 ring-offset-sheet', f.color === c && 'ring-2 ring-ink')} style={{ background: c }} />
            ))}
          </div>
        </div>
        <Input label="Full name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
        <Input label="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Co-founder, CTO" />
        <Input label="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" />
        <Button variant="primary" className="self-start" loading={save.isPending} disabled={!f.full_name.trim()} data-help="settings.me.save"
          onClick={() => save.mutate({ id: me.id, version: me.version, full_name: f.full_name.trim(), title: f.title || null, phone: f.phone || null, color: f.color })}>
          Save profile
        </Button>
      </Panel>

      {backend.mode === 'cloud' && (
        <Section title="Password">
          <Panel className="overflow-hidden">
            <ActionRow icon={<KeyRound />} label="Change password" hint="Choose a new password to sign in with." help="settings.me.password"
              onClick={() => setChangingPassword(true)} trail={<ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />} />
          </Panel>
        </Section>
      )}

      <Section title="Theme" sub="How the app looks. Only changes this device.">
        <ChoiceList label="Theme" value={theme} onChange={(t) => { setTheme(t); applyTheme(t) }} options={themes} />
      </Section>

      {backend.mode === 'local' && (
        <Section title="This device" sub="Everything is saved in this browser only. To use the app on both partners' phones, connect a Supabase project (see the README).">
          {others.length > 0 && (
            <Panel className="ledger overflow-hidden">
              {others.map((m) => (
                <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar name={m.full_name} color={m.color} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.full_name}</span>
                    <span className="block truncate text-sm text-slate">{loginName(m.email)}{m.status === 'invited' ? ' · not signed in yet' : ''}</span>
                  </span>
                  <Button size="sm" data-help="settings.me.switch" onClick={() => switchTo(m.email!, m.full_name)}>Switch to {m.full_name.split(' ')[0]}</Button>
                </div>
              ))}
            </Panel>
          )}
        </Section>
      )}

      <Panel className="overflow-hidden">
        <ActionRow icon={<LogOut />} label="Sign out" hint="Leave the app on this device." tone="danger" help="settings.me.sign_out" onClick={signOut} />
      </Panel>

      {changingPassword && (
        <Sheet open onOpenChange={(v) => !v && setChangingPassword(false)} title="Change password" description="You’ll use the new password the next time you sign in.">
          <PasswordForm backend={backend} submitLabel="Change password" onDone={() => { toast.success('Password changed'); setChangingPassword(false) }} />
        </Sheet>
      )}
    </div>
  )
}
