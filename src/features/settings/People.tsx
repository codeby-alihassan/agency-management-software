import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Lock, Plus, UserPlus } from 'lucide-react'
import { useAction } from '@/lib/api'
import { useCompany } from '@/lib/session'
import { ago } from '@/lib/dates'
import { loginEmail, loginName, loginProblem, MIN_PASSWORD } from '@/lib/login'
import type { Member, Role } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Input, Select, Textarea } from '@/components/ui/field'
import { Avatar, Chip, Panel, Section } from '@/components/ui/bits'
import { Menu } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { useConfirm } from '@/components/ui/confirm'
import { ActionRow, expandPerms, hasPerm, permissionGroups } from './shared'

export default function People() {
  const { members, roles, me, backend } = useCompany()
  const confirm = useConfirm()
  const [inviting, setInviting] = useState(false)
  const [role, setRole] = useState<Role | 'new' | null>(null)
  const [passwordFor, setPasswordFor] = useState<Member | null>(null)
  const save = useAction<Member>('save_member', { success: 'Saved' })
  const sorted = [...members].sort((a, b) => (a.status === 'disabled' ? 1 : 0) - (b.status === 'disabled' ? 1 : 0))

  return (
    <div className="flex flex-col gap-8">
      <Section title="People" sub="Everyone who can sign in to this company, and the role each one has.">
        <Panel className="ledger overflow-hidden">
          {sorted.map((m) => (
            <div key={m.id} className="flex items-start gap-3 px-4 py-3">
              <Avatar name={m.full_name} color={m.color} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{m.full_name}</span>
                  {m.id === me.id && <span className="shrink-0 text-sm text-slate">(you)</span>}
                  {m.status !== 'active' && <Chip tone={m.status === 'invited' ? 'warn' : 'neutral'}>{m.status === 'invited' ? 'Invited' : 'Off'}</Chip>}
                </div>
                <p className="truncate text-sm text-slate">
                  {[loginName(m.email), m.status === 'invited' ? 'hasn’t signed in yet' : m.status === 'disabled' ? 'turned off' : m.last_seen_at && `seen ${ago(m.last_seen_at)}`].filter(Boolean).join(' · ')}
                </p>
                <div className="mt-2 max-w-64">
                  <Select aria-label={`Role for ${m.full_name}`} value={m.role_id ?? ''} disabled={save.isPending} className="h-9 text-sm"
                    onChange={(e) => save.mutate({ id: m.id, version: m.version, role_id: e.target.value })}>
                    {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </Select>
                </div>
              </div>
              {m.id !== me.id && (
                <div className="-mt-1 -mr-2 shrink-0">
                  <Menu items={[
                    { label: 'Turn off access', hidden: m.status === 'disabled', danger: true, onSelect: async () => {
                      if (await confirm({ title: `Turn off ${m.full_name}'s access?`, body: 'They can no longer sign in. Everything they added stays.', confirm: 'Turn off', danger: true })) save.mutate({ id: m.id, version: m.version, status: 'disabled' })
                    } },
                    { label: 'Turn access back on', hidden: m.status !== 'disabled', onSelect: () => save.mutate({ id: m.id, version: m.version, status: 'active' }) },
                    { label: 'Set a new password', hidden: backend.mode !== 'cloud' || !m.email || m.status === 'disabled', onSelect: () => setPasswordFor(m) },
                  ]} />
                </div>
              )}
            </div>
          ))}
          <ActionRow tone="add" icon={<UserPlus />} label="Add a person" hint="Give someone a login and a role." help="settings.people.add" onClick={() => setInviting(true)} />
        </Panel>
        <p className="px-1 text-sm text-slate">
          {backend.mode === 'cloud'
            ? 'People sign in with the username and password you give them, then choose their own password. Send them the app link and their password yourself.'
            : 'In on-device mode, people take turns on this device from My profile.'}
        </p>
      </Section>

      <Section title="Roles" sub="What each role can see and do.">
        <Panel className="ledger overflow-hidden">
          {roles.map((r) => {
            const count = members.filter((m) => m.role_id === r.id && m.status !== 'disabled').length
            const locked = r.is_system && r.name === 'Admin'
            return (
              <button key={r.id} type="button" disabled={locked} onClick={() => setRole(r)} data-help="settings.people.role"
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors enabled:hover:bg-sunk/60 enabled:active:bg-sunk">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-medium">{r.name}{locked && <Lock className="size-3.5 text-faint" aria-label="Can't be changed" />}</span>
                  <span className="block text-sm text-slate">{r.description ?? summary(r.permissions)}</span>
                </span>
                <span className="shrink-0 text-sm text-slate">{count === 1 ? '1 person' : `${count} people`}</span>
              </button>
            )
          })}
          <ActionRow tone="add" icon={<Plus />} label="New role" hint="Choose what its people can see and do." help="settings.people.new_role" onClick={() => setRole('new')} />
        </Panel>
      </Section>

      <InviteSheet open={inviting} onClose={() => setInviting(false)} />
      {passwordFor && <PasswordSheet member={passwordFor} onClose={() => setPasswordFor(null)} />}
      {role && <RoleSheet role={role === 'new' ? undefined : role} onClose={() => setRole(null)} />}
    </div>
  )
}

function summary(perms: string[]) {
  if (perms.includes('*')) return 'Everything'
  return permissionGroups.filter((g) => g.perms.some((p) => hasPerm(perms, p.key))).map((g) => g.label).join(', ') || 'Nothing yet'
}

function InviteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const { roles, backend } = useCompany()
  const cloud = backend.mode === 'cloud'
  const fallback = roles.find((r) => r.name === 'Team member') ?? roles[roles.length - 1]
  const blank = { login: '', full_name: '', role_id: fallback?.id ?? '', password: '' }
  const [f, setF] = useState(blank)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loginError = f.login ? loginProblem(f.login) : null
  const valid = !loginProblem(f.login) && f.full_name.trim() && (!cloud || f.password.length >= MIN_PASSWORD)

  function done(message: string, ok = true) {
    if (ok) toast.success(message)
    else toast.error(message, { duration: 8000 })
    setF(blank)
    onClose()
  }

  async function add() {
    setBusy(true)
    setError(null)
    try {
      await backend.rpc('save_member', { email: loginEmail(f.login), full_name: f.full_name.trim(), role_id: f.role_id })
      await qc.invalidateQueries()
      if (cloud) {
        try {
          await backend.auth.setPassword!(f.login, f.password)
        } catch (err) {
          return done(`${f.full_name.trim()} was added, but the password wasn't saved: ${(err as Error).message} Try again with "Set a new password" on their row.`, false)
        }
      }
      done('Person added')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()} title="Add a person"
      footer={<Button variant="primary" size="lg" block loading={busy} disabled={!valid} onClick={add}>Add person</Button>}>
      <div className="flex flex-col gap-4">
        <Input label="Name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} autoFocus />
        <Input label="Username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={f.login} onChange={(e) => setF({ ...f, login: e.target.value })}
          error={loginError} hint="They sign in with this. An email address works too." />
        {cloud && (
          <Input label="Password" type="text" autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })}
            hint={`At least ${MIN_PASSWORD} characters. They choose their own after signing in.`} />
        )}
        <Select label="Role" value={f.role_id} onChange={(e) => setF({ ...f, role_id: e.target.value })} hint={roles.find((r) => r.id === f.role_id)?.description ?? undefined}>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
        {error && <p className="text-sm text-khata" role="alert">{error}</p>}
      </div>
    </Sheet>
  )
}

function PasswordSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const { backend } = useCompany()
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await backend.auth.setPassword!(member.email!, pw)
      toast.success(`${member.full_name.split(' ')[0]} can sign in with the new password`)
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={`New password for ${member.full_name}`}
      footer={<Button variant="primary" size="lg" block loading={busy} disabled={pw.length < MIN_PASSWORD} onClick={save} data-help="settings.people.set_password">Save password</Button>}>
      <div className="flex flex-col gap-4">
        <p className="text-slate">
          They sign in as <span className="font-medium text-ink">{loginName(member.email)}</span> with this password, then choose their own. Tell them the password yourself.
        </p>
        <Input label="Temporary password" type="text" autoComplete="off" autoFocus value={pw} onChange={(e) => setPw(e.target.value)}
          hint={`At least ${MIN_PASSWORD} characters.`} error={error} />
      </div>
    </Sheet>
  )
}

function RoleSheet({ role, onClose }: { role?: Role; onClose: () => void }) {
  const confirm = useConfirm()
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [perms, setPerms] = useState<string[]>(() => expandPerms(role?.permissions ?? ['projects.view', 'ideas.view', 'plan.view']))
  const save = useAction('save_role', { success: role ? 'Role saved' : 'Role added', onSuccess: onClose })
  const del = useAction('delete_role', { success: 'Role deleted', onSuccess: onClose })
  const toggle = (k: string) => setPerms((p) => {
    let next = p.includes(k) ? p.filter((x) => x !== k) : [...p, k]
    // editing something means seeing it, and not seeing it means not editing it
    const mod = k.split('.')[0]
    if (!p.includes(k) && !k.endsWith('.view') && ['finance', 'projects', 'ideas', 'plan'].includes(mod)) next = [...new Set([...next, `${mod}.view`])]
    if (p.includes(k) && k.endsWith('.view')) next = next.filter((x) => !x.startsWith(`${mod}.`))
    return next
  })
  return (
    <Sheet open onOpenChange={(v) => !v && onClose()} title={role ? `Edit ${role.name}` : 'New role'}
      footer={
        <div className="flex gap-2">
          {role && !role.is_system && (
            <Button variant="quiet" size="lg" loading={del.isPending} data-help="settings.people.delete_role"
              onClick={async () => { if (await confirm({ title: `Delete the ${role.name} role?`, confirm: 'Delete', danger: true })) del.mutate({ id: role.id }) }}>
              Delete role
            </Button>
          )}
          <Button variant="primary" size="lg" block loading={save.isPending} disabled={!name.trim()}
            onClick={() => save.mutate({ ...(role ? { id: role.id, version: role.version } : {}), name: name.trim(), description: description.trim() || null, permissions: perms })}>
            {role ? 'Save role' : 'Add role'}
          </Button>
        </div>
      }>
      <div className="flex flex-col gap-5">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Designer" autoFocus={!role} />
        <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        {permissionGroups.map((g) => (
          <fieldset key={g.label}>
            <legend className="mb-1.5 px-1 text-sm font-semibold">{g.label}</legend>
            <div className="ledger overflow-hidden rounded-2xl bg-sheet">
              {g.perms.map((p) => (
                <label key={p.key} className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-sunk/60">
                  <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--ink)]" checked={perms.includes(p.key)} onChange={() => toggle(p.key)} />
                  <span>{p.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </Sheet>
  )
}
