import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cloudConfigured } from '@/lib/backend'

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <rect width="100" height="100" rx="23" fill="#0F1B2D" />
      <rect x="35.2" y="19.5" width="49.6" height="16" rx="8" fill="#FFFFFF" />
      <rect x="25.2" y="42" width="49.6" height="16" rx="8" fill="#17B890" />
      <rect x="15.2" y="64.5" width="49.6" height="16" rx="8" fill="#5B8CFF" />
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
      <h1 className="text-xl font-semibold">Betterflow couldn't start</h1>
      <p className="text-slate">{error?.message ?? 'Something went wrong while loading.'}</p>
      <p className="text-sm text-faint">If you're in a private window, on-device storage may be blocked. Try a normal window, or check your connection.</p>
      <div className="flex gap-2">
        <Button variant="primary" onClick={() => (retry ? retry() : location.reload())}>Try again</Button>
      </div>
    </div>
  )
}
