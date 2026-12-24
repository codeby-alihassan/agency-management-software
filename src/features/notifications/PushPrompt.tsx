import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { useCompany } from '@/lib/session'
import { syncPush, turnOnPush, usePushState } from '@/lib/push'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'

const ASKED = 'cos.push.asked'

/** Turns notifications on for this device and says how it went. */
export function useTurnOn() {
  const { backend } = useCompany()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  async function turnOn() {
    setBusy(true)
    try {
      await turnOnPush(backend)
      toast.success('Notifications are on for this device')
      return true
    } catch (e) {
      toast.error((e as Error).message)
      return false
    } finally {
      setBusy(false)
      qc.invalidateQueries({ queryKey: ['push_prefs'] })
    }
  }
  return { turnOn, busy }
}

/** Mounted once: keeps this device subscribed, opens tapped notifications, and asks the first time. */
export function PushAsk() {
  const { backend, me } = useCompany()
  const nav = useNavigate()
  const state = usePushState()
  const { turnOn, busy } = useTurnOn()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    void syncPush(backend)
  }, [backend, me.id])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMessage = (e: MessageEvent) => {
      const link = e.data?.type === 'open' ? e.data.link : null
      if (typeof link === 'string' && /^\/(?!\/)/.test(link)) nav(link)
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [nav])

  useEffect(() => {
    if (state !== 'off' || localStorage.getItem(ASKED)) return
    const t = setTimeout(() => setOpen(true), 4000)
    return () => clearTimeout(t)
  }, [state])

  function close() {
    localStorage.setItem(ASKED, '1')
    setOpen(false)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => (v ? setOpen(true) : close())}
      title="Turn on notifications?"
      askOwner={false}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="lg" block loading={busy} data-help="push.on" onClick={async () => { await turnOn(); close() }}>Turn on</Button>
          <Button variant="quiet" block data-help="push.later" onClick={close}>Not now</Button>
        </div>
      }
    >
      <p className="text-slate">
        Get a message on this device whenever someone changes something in the company, even when the app is closed. You can choose what to hear about in Settings.
      </p>
    </Sheet>
  )
}

/** Small card in the menu while notifications are off on this device. */
export function PushCard() {
  const state = usePushState()
  const { turnOn, busy } = useTurnOn()
  if (state !== 'off' && state !== 'install') return null
  return (
    <div className="mx-2 mb-2 rounded-xl bg-indigo-soft p-3">
      <p className="flex items-center gap-2 text-sm font-medium"><BellRing className="size-4 shrink-0 text-indigo" /> Notifications are off</p>
      {state === 'off' ? (
        <Button size="sm" variant="primary" block className="mt-2" loading={busy} data-help="push.on" onClick={turnOn}>Turn on</Button>
      ) : (
        <Link to="/settings/notifications" data-help="push.install" className="mt-1 block text-sm text-indigo underline underline-offset-2">See how to turn them on</Link>
      )}
    </div>
  )
}
