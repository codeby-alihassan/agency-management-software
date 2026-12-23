import type { SectionKey } from './nav'

/** Remembers the last page opened in each section, so a section opens where you left it. */
const KEY = 'cos.nav.places'
// these open a sheet or run an action once; they are not a place to come back to
const TRANSIENT = ['txn', 'task', 'add', 'record', 'edit', 'new']

type Places = Partial<Record<SectionKey | '_last', string>>

function read(): Places {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Places
  } catch {
    return {}
  }
}

export function rememberPlace(section: SectionKey, pathname: string, search: string) {
  const params = new URLSearchParams(search)
  TRANSIENT.forEach((k) => params.delete(k))
  const q = params.toString()
  const to = pathname + (q ? `?${q}` : '')
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), [section]: to, _last: to }))
  } catch {
    /* storage blocked */
  }
}

export function lastPlace(section: SectionKey | '_last') {
  return read()[section]
}
