import { useSyncExternalStore } from 'react'
import { AppError, type Backend } from './backend'

/**
 * Phone notifications on this device.
 * install: iPhone, where the app must be on the Home Screen first.
 */
export type PushState = 'loading' | 'unsupported' | 'install' | 'blocked' | 'off' | 'on'

export interface PushDevice {
  id: string
  endpoint: string
  user_agent: string | null
  created_at: string
  last_ok_at: string | null
}
export interface PushPrefs {
  everything: boolean
  /** Also for changes this person makes themselves. */
  own: boolean
  sections: string[]
  ready: boolean
  devices: PushDevice[]
}

// Remembers that this device was turned on, so a subscription the browser drops comes back by itself.
const FLAG = 'cos.push'

let state: PushState = 'loading'
let endpoint: string | null = null
const subs = new Set<() => void>()
function set(next: PushState, ep: string | null = null) {
  state = next
  endpoint = ep
  subs.forEach((s) => s())
}
const listen = (cb: () => void) => {
  subs.add(cb)
  return () => void subs.delete(cb)
}
export const usePushState = () => useSyncExternalStore(listen, () => state)
export const currentEndpoint = () => endpoint

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

function supported(): PushState | null {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return null
  return isIos() && !installed() ? 'install' : 'unsupported'
}

/** The app's service worker, or null when there is none (it is not there in development). */
async function worker(ms = 8000): Promise<ServiceWorkerRegistration | null> {
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), ms))])
}

function keyBytes(key: string) {
  return Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
}

async function subscribe(backend: Backend, reg: ServiceWorkerRegistration) {
  const key = await backend.push!.init()
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(key) }
  let sub: PushSubscription
  try {
    sub = await reg.pushManager.subscribe(options)
  } catch (e) {
    // subscribed earlier with another key: start over
    const old = await reg.pushManager.getSubscription()
    if (!old) throw e
    await old.unsubscribe()
    sub = await reg.pushManager.subscribe(options)
  }
  await save(backend, sub)
  return sub
}

async function save(backend: Backend, sub: PushSubscription) {
  const { keys } = sub.toJSON()
  await backend.rpc('push_subscribe', { endpoint: sub.endpoint, p256dh: keys?.p256dh, auth: keys?.auth, user_agent: navigator.userAgent })
}

/** Works out where this device stands. Runs once when the app opens. */
export async function syncPush(backend: Backend) {
  if (!backend.push) return set('unsupported')
  const no = supported()
  if (no) return set(no)
  if (Notification.permission === 'denied') return set('blocked')
  if (Notification.permission !== 'granted' || !localStorage.getItem(FLAG)) return set('off')
  try {
    const reg = await worker()
    if (!reg) return set('unsupported')
    let sub = await reg.pushManager.getSubscription()
    if (sub) await save(backend, sub)
    else sub = await subscribe(backend, reg)
    set('on', sub.endpoint)
  } catch {
    // offline: what the browser says is the best guess
    const sub = await navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription(), () => null)
    set(sub ? 'on' : 'off', sub?.endpoint ?? null)
  }
}

/** Must be called from a tap: browsers only ask for permission then. */
export async function turnOnPush(backend: Backend) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    set(permission === 'denied' ? 'blocked' : 'off')
    throw new AppError(permission === 'denied' ? 'Notifications are blocked for this app. Allow them in your browser or phone settings.' : 'Notifications were not allowed', 'push')
  }
  const reg = await worker()
  if (!reg) throw new AppError("This browser isn't ready for notifications yet. Reload the app and try again.", 'push')
  const sub = await subscribe(backend, reg)
  localStorage.setItem(FLAG, '1')
  set('on', sub.endpoint)
}

/** Also runs on sign-out, so the next person on this device doesn't get someone else's news. */
export async function turnOffPush(backend: Backend) {
  localStorage.removeItem(FLAG)
  if (!('serviceWorker' in navigator)) return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager?.getSubscription()
  if (sub) {
    // Either one alone stops the notifications, so try both
    const done = await Promise.allSettled([backend.rpc('push_unsubscribe', { endpoint: sub.endpoint }), sub.unsubscribe()])
    if (done.every((d) => d.status === 'rejected')) throw new AppError("Couldn't turn off notifications. Try again.", 'push')
  }
  if (state === 'on') set('off')
}

export function deviceName(ua: string | null) {
  if (!ua) return 'A device'
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device'
  const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : null
  return browser ? `${os} · ${browser}` : os
}
