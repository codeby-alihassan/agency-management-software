import { useQueryClient } from '@tanstack/react-query'
import type { Backend } from '@/lib/backend'
import { Logo } from '@/app/Splash'
import { Button } from '@/components/ui/button'

export default function NoAccess({ backend, disabled }: { backend: Backend; disabled: boolean }) {
  const qc = useQueryClient()
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <Logo size={34} />
      <h1 className="text-2xl font-semibold tracking-tight">{disabled ? 'Your access is turned off' : "You haven't been invited yet"}</h1>
      <p className="text-slate">
        {disabled
          ? 'An admin turned off your access to this company. Ask them to turn it back on.'
          : 'This company is already set up. Ask an admin to add you in Settings → People and give you a password, then sign in again.'}
      </p>
      <Button
        variant="secondary"
        className="self-start"
        onClick={async () => {
          await backend.auth.signOut()
          await qc.resetQueries()
        }}
      >
        Sign out
      </Button>
    </div>
  )
}
