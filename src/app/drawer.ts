import { useSyncExternalStore } from 'react'

/** The phone's navigation drawer (rail + list). Pages open it from their header's menu button. */
let open = false
const subs = new Set<() => void>()
const set = (v: boolean) => {
  if (open === v) return
  open = v
  subs.forEach((s) => s())
}

export const drawer = {
  open: () => set(true),
  close: () => set(false),
  toggle: () => set(!open),
  get: () => open,
  subscribe(cb: () => void) {
    subs.add(cb)
    return () => subs.delete(cb)
  },
}

export function useDrawerOpen() {
  return useSyncExternalStore(drawer.subscribe, drawer.get, drawer.get)
}
