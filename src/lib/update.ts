import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { useRegisterSW } from 'virtual:pwa-register/react'

const CHECK_EVERY = 10 * 60_000

/**
 * Puts a new version in place by itself. It waits while someone might lose work: a sheet is open,
 * a voice note is being recorded, or they have typed something on this page.
 */
export function useAutoUpdate() {
  const { pathname } = useLocation()
  const typed = useRef(false)
  const reg = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW({
    immediate: true,
    onRegisteredSW: (_url, r) => { reg.current = r },
  })

  useEffect(() => {
    typed.current = false
  }, [pathname])

  useEffect(() => {
    const onInput = () => { typed.current = true }
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) reg.current?.update().catch(() => {})
    }
    document.addEventListener('input', onInput, true)
    document.addEventListener('visibilitychange', check)
    const t = setInterval(check, CHECK_EVERY)
    return () => {
      document.removeEventListener('input', onInput, true)
      document.removeEventListener('visibilitychange', check)
      clearInterval(t)
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    let done = false
    const apply = () => {
      const busy = typed.current || pathname.endsWith('/new') || document.querySelector('[role="dialog"]:not([data-drawer]), [role="alertdialog"], [data-busy]')
      if (done || busy) return
      done = true
      void updateServiceWorker(true)
    }
    apply()
    const t = setInterval(apply, 2000)
    return () => clearInterval(t)
  }, [ready, pathname, updateServiceWorker])
}
