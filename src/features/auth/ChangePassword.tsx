import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Backend } from '@/lib/backend'
import { Logo } from '@/app/Splash'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { MIN_PASSWORD } from '@/lib/login'

/** New password + repeat it. Used on first sign-in and in My profile. */
export function PasswordForm({ backend, submitLabel, onDone }: { backend: Backend; submitLabel: string; onDone?: () => void }) {
  const qc = useQueryClient()
  const [pw, setPw] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pw.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters`)
    if (pw !== again) return setError('The two passwords are not the same')
    setBusy(true)
    setError(null)
    try {
      await backend.auth.changePassword(pw)
      setPw('')
      setAgain('')
      await qc.invalidateQueries()
      onDone?.()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {/* lets password managers save the new password against the right login */}
      <input type="text" name="username" autoComplete="username" hidden readOnly />
      <Input label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)}
        hint={`At least ${MIN_PASSWORD} characters.`} />
      <Input label="Type it again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      {error && <p className="-mt-1 text-sm text-khata" role="alert">{error}</p>}
      <Button type="submit" variant="primary" size="lg" loading={busy} disabled={!pw || !again} className="self-start">{submitLabel}</Button>
    </form>
  )
}

/** Shown after signing in with a default or temporary password, before anything else. */
export default function ChangePassword({ backend }: { backend: Backend }) {
  const qc = useQueryClient()
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6 py-10">
      <Logo size={34} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Choose your own password</h1>
        <p className="mt-1 text-slate">You signed in with a password someone else knows. Set one only you know before you continue.</p>
      </div>
      <PasswordForm backend={backend} submitLabel="Save and continue" />
      <button type="button" className="self-start text-sm text-slate hover:text-ink"
        onClick={async () => { await backend.auth.signOut(); await qc.resetQueries() }}>
        Sign out
      </button>
    </div>
  )
}
