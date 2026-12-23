import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')

export async function freshDb() {
  const db = new PGlite()
  await db.exec(readFileSync(join(root, 'src/lib/backend/auth-stub.sql'), 'utf8'))
  const dir = join(root, 'supabase/migrations')
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql') && !f.includes('supabase_only')).sort()) {
    try {
      await db.exec(readFileSync(join(dir, f), 'utf8'))
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`)
    }
  }
  return db
}

export async function asUser(db: PGlite, id: string, email: string) {
  await db.query(`insert into auth.users (id, email) values ($1, $2) on conflict do nothing`, [id, email])
  await db.query(`select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [
    id,
    JSON.stringify({ sub: id, email }),
  ])
}

export async function rpc<T = any>(db: PGlite, name: string, p: unknown = {}): Promise<T> {
  const r = await db.query<{ r: T }>(`select public.${name}($1::jsonb) as r`, [JSON.stringify(p)])
  return r.rows[0].r
}
