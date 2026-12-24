import { PGliteWorker } from '@electric-sql/pglite/worker'
import authStub from './auth-stub.sql?raw'
import { blobstore } from './blobstore'
import { loginEmail } from '../login'
import { actingOwner } from '../acting'
import { type AuthUser, type Backend, AppError, toAppError } from './types'

const migrations = import.meta.glob('/supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const USER_KEY = 'cos.local.user'
const listeners = new Set<() => void>()
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('company-os') : null

function readUser(): AuthUser | null {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
  } catch {
    return null
  }
}

async function migrate(pg: PGliteWorker) {
  await pg.exec(authStub)
  await pg.exec('create table if not exists public._migrations (name text primary key, at timestamptz not null default now())')
  const names = Object.keys(migrations)
    .filter((n) => !n.includes('supabase_only'))
    .sort()
  for (const path of names) {
    const name = path.split('/').pop()!
    await pg.transaction(async (tx) => {
      const done = await tx.query('select 1 from public._migrations where name = $1', [name])
      if (done.rows.length) return
      await tx.exec(migrations[path])
      await tx.query('insert into public._migrations (name) values ($1)', [name])
    })
  }
  // keep the change feed small
  await pg.exec("delete from app.changes where at < now() - interval '3 days'")
}

const READ_ONLY = /^(list_|get_|session$|money_overview|dashboard|calendar|search|notifications$|activity|report|distribution_preview|owner_statement|export_all)/
const flushChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('cos-db-flush') : null

/** Ask the database worker to write everything to IndexedDB; resolves when done (or after 20s, never hangs). */
function flushToDisk(): Promise<void> {
  if (!flushChannel) return Promise.resolve()
  const id = crypto.randomUUID()
  return new Promise((resolve) => {
    const done = () => {
      flushChannel.removeEventListener('message', onMsg)
      clearTimeout(timer)
      resolve()
    }
    const onMsg = (e: MessageEvent<{ done?: string }>) => e.data?.done === id && done()
    const timer = setTimeout(done, 20_000)
    flushChannel.addEventListener('message', onMsg)
    flushChannel.postMessage({ id })
  })
}

export async function createLocalBackend(): Promise<Backend> {
  const pg = await PGliteWorker.create(new Worker(new URL('./pglite.worker.ts', import.meta.url), { type: 'module' }))
  if (import.meta.env.DEV) (window as unknown as { __pg: unknown }).__pg = pg
  // Ask the browser not to clear this data when space runs low. Granted silently for installed apps.
  navigator.storage?.persist?.().catch(() => {})
  await migrate(pg)
  await flushToDisk()

  const emit = () => listeners.forEach((l) => l())
  window.addEventListener('storage', (e) => e.key === USER_KEY && emit())

  /** Uses the app as this person on this device, adding them to the stand-in auth table. */
  async function actAs(email: string) {
    const clean = email.trim().toLowerCase()
    const existing = await pg.query<{ id: string }>('select id from auth.users where lower(email) = $1', [clean])
    const id = existing.rows[0]?.id ?? crypto.randomUUID()
    if (!existing.rows.length) {
      await pg.query('insert into auth.users (id, email) values ($1, $2)', [id, clean])
      await flushToDisk()
    }
    localStorage.setItem(USER_KEY, JSON.stringify({ id, email: clean }))
    emit()
  }

  const subs = new Set<(entity: string) => void>()
  channel?.addEventListener('message', (e) => subs.forEach((s) => s(String(e.data))))

  const backend: Backend = {
    mode: 'local',
    async rpc<T>(name: string, p?: unknown): Promise<T> {
      if (!/^[a-z_]+$/.test(name)) throw new AppError('Unknown action')
      const user = readUser()
      try {
        return await pg.transaction(async (tx) => {
          await tx.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true), set_config('request.headers', $3, true)", [
            user?.id ?? '',
            JSON.stringify(user ? { sub: user.id, email: user.email } : {}),
            JSON.stringify({ 'x-acting-owner': actingOwner() }),
          ])
          const r = await tx.query<{ r: T }>(`select public.${name}($1::jsonb) as r`, [JSON.stringify(p ?? {})])
          return r.rows[0].r
        })
      } catch (e) {
        throw toAppError(e)
      } finally {
        if (!READ_ONLY.test(name)) {
          // a change: wait until it is on disk before telling the caller it's saved
          await flushToDisk()
          channel?.postMessage(name)
        }
      }
    },
    auth: {
      async user() {
        return readUser()
      },
      onChange(cb) {
        listeners.add(cb)
        return () => listeners.delete(cb)
      },
      // this browser is the lock in on-device mode, so passwords aren't checked
      async signIn(login) {
        await actAs(loginEmail(login))
      },
      async changePassword() {},
      async switchTo(email) {
        await actAs(email)
      },
      async signOut() {
        localStorage.removeItem(USER_KEY)
        emit()
      },
    },
    files: {
      upload: (path, blob) => blobstore.put(path, blob),
      async url(path) {
        const b = await blobstore.get(path)
        if (!b) throw new AppError('This file is not on this device')
        return URL.createObjectURL(b)
      },
      remove: (path) => blobstore.del(path),
    },
    subscribe(_companyId, cb) {
      subs.add(cb)
      return () => subs.delete(cb)
    },
  }
  return backend
}
