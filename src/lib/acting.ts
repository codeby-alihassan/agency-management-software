import { useSyncExternalStore } from 'react'

/**
 * Which owner is doing the work. Owners often share one sign-in, so the app remembers the pick on
 * this device and sends it with every request; the server writes it next to each change.
 */
const KEY = 'cos.owner'
const subs = new Set<() => void>()

export function actingOwner(): string | null {
  return localStorage.getItem(KEY)
}

export function setActingOwner(id: string) {
  localStorage.setItem(KEY, id)
  subs.forEach((s) => s())
}

/** Signing out forgets the pick, so the next person is asked. */
export function forgetActingOwner() {
  localStorage.removeItem(KEY)
  subs.forEach((s) => s())
}

const listen = (cb: () => void) => {
  subs.add(cb)
  addEventListener('storage', cb)
  return () => {
    subs.delete(cb)
    removeEventListener('storage', cb)
  }
}
export const useActingOwner = () => useSyncExternalStore(listen, actingOwner)
