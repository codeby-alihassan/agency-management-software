import { useState } from 'react'
import { motion } from 'motion/react'
import { useQueryClient } from '@tanstack/react-query'
import { HardDrive } from 'lucide-react'
import type { Backend } from '@/lib/backend'
import { Logo } from '@/app/Splash'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'
import { loginProblem } from '@/lib/login'

export default function SignIn({ backend }: { backend: Backend }) {
  const qc = useQueryClient()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const local = backend.mode === 'local'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const problem = loginProblem(login)
    if (problem) return setError(problem)
    if (!local && !password) return setError('Enter your password')
    setBusy(true)
    setError(null)
    try {
      await backend.auth.signIn(login, password)
      await qc.invalidateQueries()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#0F1B2D] px-6 pt-10 pb-8 text-white dark:bg-[#151C2E] md:w-[44%] md:px-12 md:py-14">
        <div className="flex items-center gap-3">
          <Logo size={34} />
          <span className="text-xl font-bold tracking-tight">better<span className="text-[#17B890]">flow</span></span>
        </div>
        <div className="mt-10 md:mt-0">
          <p className="max-w-sm text-2xl leading-snug font-medium tracking-tight md:text-3xl">
            Every rupee in, every rupee out, and exactly whose it is.
          </p>
          <p className="mt-4 max-w-sm text-base opacity-70">Money, projects, ideas and plans for the people who run the company.</p>
        </div>
        {/* ledger rules: the brand's one decorative device */}
        <div className="pointer-events-none absolute inset-y-0 left-[18%] hidden w-px bg-[#17B890] opacity-50 md:left-[9%] md:block" aria-hidden />
      </aside>
      <main className="flex flex-1 items-center justify-center px-6 py-10">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          <form onSubmit={submit} className="flex flex-col gap-5">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
              <p className="mt-1 text-slate">
                {local ? 'Pick a username. You can add your partners once your company is set up.' : 'Use the username and password you were given.'}
              </p>
            </div>
            <Input label="Username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus
              value={login} onChange={(e) => setLogin(e.target.value)} />
            {!local && (
              <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            )}
            {error && <p className="-mt-2 text-sm text-khata" role="alert">{error}</p>}
            <Button type="submit" variant="primary" size="lg" loading={busy} block>
              {local ? 'Continue' : 'Sign in'}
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
        </motion.div>
      </main>
    </div>
  )
}
