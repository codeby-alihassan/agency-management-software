import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cloudConfigured } from '@/lib/backend'

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <rect width="100" height="100" rx="22" fill="var(--ink)" />
      <rect x="30" y="18" width="4.5" height="64" rx="2" fill="#B0243A" />
      <rect x="40" y="30" width="36" height="6" rx="3" fill="var(--paper)" />
      <rect x="40" y="47" width="26" height="6" rx="3" fill="var(--paper)" />
      <rect x="40" y="64" width="31" height="6" rx="3" fill="#17775A" />
    </svg>
  )
}

export function Splash() {
  // the on-device database takes a while the first time; say so instead of pulsing silently.
  // Counted from page load, so the hint doesn't flicker as one loading step hands over to the next.
  const [slow, setSlow] = useState(() => performance.now() > 4000)
  useEffect(() => {
    if (slow) return
    const t = setTimeout(() => setSlow(true), Math.max(0, 4000 - performance.now()))
    return () => clearTimeout(t)
  }, [slow])
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="animate-pulse"><Logo size={44} /></div>
      {slow && (
        <p className="max-w-xs text-sm text-slate" role="status">
          {cloudConfigured() ? 'Still connecting. Check your internet if this takes long.' : 'Getting the database on this device ready. The first start can take up to a minute.'}
        </p>
      )}
    </div>
  )
}

export function Fatal({ error, retry }: { error: Error | null; retry?: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <Logo size={36} />
      <h1 className="text-xl font-semibold">Company OS couldn't start</h1>
      <p className="text-slate">{error?.message ?? 'Something went wrong while loading.'}</p>
      <p className="text-sm text-faint">If you're in a private window, on-device storage may be blocked. Try a normal window, or check your connection.</p>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => (retry ? retry() : location.reload())}>Try again</Button>
      </div>
    </div>
  )
}
