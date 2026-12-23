import { useState } from 'react'
import { motion } from 'motion/react'
import { useQueryClient } from '@tanstack/react-query'
import { HardDrive } from 'lucide-react'
import type { Backend } from '@/lib/backend'
import { Logo } from '@/app/Splash'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'

export default function SignIn({ backend }: { backend: Backend }) {
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const local = backend.mode === 'local'

  async function start(e: React.FormEvent) {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address')
    setBusy(true)
    setError(null)
    try {
      const r = await backend.auth.start(email)
      if (r === 'code_sent') setStage('code')
      else await qc.invalidateQueries()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await backend.auth.verify(email, code)
      await qc.invalidateQueries()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#131A2B] px-6 pt-10 pb-8 text-white dark:bg-[#151C2E] md:w-[44%] md:px-12 md:py-14">
        <div className="flex items-center gap-3">
          <Logo size={34} />
          <span className="text-lg font-semibold tracking-tight">Company OS</span>
        </div>
        <div className="mt-10 md:mt-0">
          <p className="max-w-sm text-2xl leading-snug font-medium tracking-tight md:text-3xl">
            Every rupee in, every rupee out, and exactly whose it is.
          </p>
          <p className="mt-4 max-w-sm text-base opacity-70">Money, projects, ideas and plans for the people who run the company.</p>
        </div>
        {/* ledger rules: the brand's one decorative device */}
        <div className="pointer-events-none absolute inset-y-0 left-[18%] w-px bg-[#B0243A] opacity-60 md:left-[9%]" aria-hidden />
      </aside>
      <main className="flex flex-1 items-center justify-center px-6 py-10">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          {stage === 'email' ? (
            <form onSubmit={start} className="flex flex-col gap-5">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
                <p className="mt-1 text-slate">
                  {local ? 'Use your work email. You can invite your partners once your company is set up.' : "We'll email you a 6-digit code. No password to remember."}
                </p>
              </div>
              <Input label="Email" type="email" inputMode="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" error={error} />
              <Button type="submit" variant="primary" size="lg" loading={busy} block>
                {local ? 'Continue' : 'Email me a code'}
              </Button>
              {local && (
                <div className="flex gap-3 rounded-xl bg-saffron-soft p-3.5 text-sm text-saffron">
                  <HardDrive className="mt-0.5 size-4 shrink-0" />
                  <p>
                    On-device mode: everything is saved in this browser only. To share one company across all owners' phones and laptops, connect a Supabase project. The README explains how.
                  </p>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={verify} className="flex flex-col gap-5">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
                <p className="mt-1 text-slate">We sent a 6-digit code to <span className="font-medium text-ink">{email}</span>.</p>
              </div>
              <Input
                label="Code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={8}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className="num text-center text-2xl tracking-[0.4em]"
                error={error}
              />
              <Button type="submit" variant="primary" size="lg" loading={busy} disabled={code.length < 6} block>Sign in</Button>
              <div className="flex justify-between text-sm">
                <button type="button" className="text-slate hover:text-ink" onClick={() => { setStage('email'); setCode(''); setError(null) }}>Use another email</button>
                <button type="button" className="text-indigo" onClick={(e) => start(e as unknown as React.FormEvent)}>Send a new code</button>
              </div>
            </form>
          )}
        </motion.div>
      </main>
    </div>
  )
}
