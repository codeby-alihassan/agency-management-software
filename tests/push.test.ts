import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { PGlite } from '@electric-sql/pglite'
import { asUser, freshDb, rpc } from './db'
import { b64u, encrypt, newVapidKeys, unb64u, vapidHeader } from '../supabase/functions/push/webpush'
import { compose, personal } from '../supabase/functions/push/message'

describe('web push encryption', () => {
  it('matches the example in RFC 8291', async () => {
    const pub = unb64u('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8')
    const jwk = { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)) }
    const alg = { name: 'ECDH', namedCurve: 'P-256' }
    const keys = {
      publicKey: await crypto.subtle.importKey('jwk', jwk, alg, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg, true, ['deriveBits']),
    }
    const out = await encrypt(
      'When I grow up, I want to be a watermelon',
      'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      'BTBZMqHH6r4Tts7J_aSIgg',
      { salt: unb64u('DGv6ra1nlYgDCS1FRnbzlw'), keys },
    )
    expect(b64u(out)).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    )
  })

  it('signs a header the public key can verify', async () => {
    const k = await newVapidKeys()
    const h = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', { ...k, subject: 'https://example.com' })
    const [, head, claims, sig] = h.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=/)!
    expect(JSON.parse(atob(claims)).aud).toBe('https://fcm.googleapis.com')
    const alg = { name: 'ECDSA', namedCurve: 'P-256' }
    const pub = await crypto.subtle.importKey('raw', unb64u(k.publicKey), alg, false, ['verify'])
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64u(sig), new TextEncoder().encode(`${head}.${claims}`))).toBe(true)
  })
})

describe('notification text', () => {
  const base = { action: 'create', actor_name: 'Ali', link: '/x', tag: 't' }
  it('says who did what, and how much', () => {
    expect(compose({ ...base, entity_type: 'transactions', kind: 'expense', title: 'Hosting', amount: 25000000 }, 0, 'PKR', 'lakh')).toMatchObject({
      title: '💸 Naya kharcha: Rs 2,50,000', body: 'Hosting\nAli ne add kiya', icon: 'out',
    })
    expect(compose({ ...base, action: 'update', entity_type: 'tasks', title: 'Logo', from_status: 'todo', status: 'done' }, 2, 'PKR')).toMatchObject({
      title: '✅ Task mukammal', body: 'Logo\nAli ne mukammal kiya\n+2 aur tabdeeliyan',
    })
  })
  it('puts messages for one person in Roman Urdu', () => {
    expect(personal({ title: 'Ali gave you a task', body: 'Logo' })).toEqual({ title: '📝 Aap ke liye naya task', body: 'Logo\nAli ne diya', icon: 'task' })
    expect(personal({ title: 'Something else', body: null })).toEqual({ title: 'Something else', body: '', icon: 'bell' })
  })
})

describe('who gets a notification', () => {
  let db: PGlite
  const a = '00000000-0000-4000-8000-00000000000a'
  const b = '00000000-0000-4000-8000-00000000000b'
  beforeAll(async () => {
    db = await freshDb()
    // stand-ins for what Supabase has: the roles, and pg_net writing down each call
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema net; create table net.calls (body jsonb);
      create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint
      language sql as $$ insert into net.calls values (body) returning 1::bigint $$;`)
    const dir = join(import.meta.dirname, '../supabase/migrations')
    for (const f of readdirSync(dir).filter((f) => /_push_.*supabase_only\.sql$/.test(f)).sort()) await db.exec(readFileSync(join(dir, f), 'utf8'))
  })
  afterAll(() => db?.close())

  const sub = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) })
  const calls = async () => {
    const r = await db.query<{ body: any }>('delete from net.calls returning body')
    return r.rows.map((x) => x.body)
  }

  it('tells the partner about a change, and the person who made it only if they want that', async () => {
    await asUser(db, a, 'ali@example.com')
    await rpc(db, 'setup_company', {
      company: { name: 'Example Labs', base_currency: 'PKR' },
      me: { full_name: 'Ali' },
      owners: [
        { name: 'Ali', is_me: true, ownership_pct: 50, profit_pct: 50 },
        { name: 'Bilal', email: 'bilal@example.com', ownership_pct: 50, profit_pct: 50 },
      ],
      accounts: [{ name: 'Cash', type: 'cash', opening_balance: 0 }],
    })
    await rpc(db, 'push_config_init', { vapid_public: 'k', vapid_private_jwk: {}, hook_secret: 's'.repeat(40), function_url: 'https://x.test/push', subject: 'https://x.test' })
    await rpc(db, 'push_subscribe', sub('ali'))
    await calls()

    // alone in the company: their own changes still reach their phone
    await rpc(db, 'save_client', { name: 'Solo' })
    const solo = await rpc(db, 'push_deliveries', (await calls())[0])
    expect(solo.recipients).toHaveLength(1)
    expect(compose(solo.recipients[0].item, 0, 'PKR', null, solo.recipients[0].own).body).toContain('Ali ne add kiya')
    // the owners share this sign-in: whoever was picked is named
    const bilal = (await rpc(db, 'session')).owners.find((o: any) => o.name === 'Bilal')
    const pick = (id: string) => db.query(`select set_config('request.headers', $1, false)`, [JSON.stringify({ 'x-acting-owner': id })])
    await db.query('update app.owners set member_id = null where id = $1', [bilal.id])
    await calls()
    await pick(bilal.id)
    await rpc(db, 'save_client', { name: 'By Bilal' })
    const his = await rpc(db, 'push_deliveries', (await calls())[0])
    expect(his.recipients[0].item.actor_name).toBe('Bilal')
    expect((await rpc(db, 'activity'))[0]).toMatchObject({ title: 'By Bilal', actor_name: 'Bilal' })
    expect((await rpc(db, 'list_audit'))[0].actor_name).toBe('Bilal')
    await pick('not-an-id')
    await rpc(db, 'save_client', { name: 'By default' })
    await calls()
    expect((await rpc(db, 'activity'))[0].actor_name).toBe('Ali')
    const account = (await rpc(db, 'session')).accounts[0]
    await db.query('update app.money_accounts set name = $1 where id = $2', ['Main cash', account.id])
    const acc = await rpc(db, 'push_deliveries', (await calls())[0])
    expect(acc.recipients[0].item).toMatchObject({ entity_type: 'money_accounts', title: 'Main cash', link: '/settings/accounts' })
    expect((await rpc(db, 'save_push_prefs', { own: false })).own).toBe(false)
    await asUser(db, b, 'bilal@example.com')
    await rpc(db, 'session')
    await rpc(db, 'push_subscribe', sub('bilal'))
    await calls()

    await asUser(db, a, 'ali@example.com')
    await rpc(db, 'save_client', { name: 'Ahmed Traders' })
    const [hook] = await calls()
    expect(hook.audit_id).toBeTruthy()
    const d = await rpc(db, 'push_deliveries', hook)
    expect(d.recipients).toHaveLength(1)
    expect(d.recipients[0].subscriptions.map((s: any) => s.endpoint)).toEqual([sub('bilal').endpoint])
    expect(compose(d.recipients[0].item, d.recipients[0].more, d.currency)).toMatchObject({ title: '👤 Naya client', body: 'Ahmed Traders\nAli ne add kiya' })
  })

  it('respects the sections someone turned off', async () => {
    await asUser(db, b, 'bilal@example.com')
    await rpc(db, 'save_push_prefs', { sections: ['money'] })
    await asUser(db, a, 'ali@example.com')
    await rpc(db, 'save_client', { name: 'Second client' })
    const [hook] = await calls()
    expect((await rpc(db, 'push_deliveries', hook)).recipients).toHaveLength(0)
  })

  it('refuses addresses that are not a browser push service, and stops after unsubscribing', async () => {
    await expect(rpc(db, 'push_subscribe', { ...sub('x'), endpoint: 'https://evil.example/x' })).rejects.toThrow(/supported/)
    await asUser(db, b, 'bilal@example.com')
    expect((await rpc(db, 'push_unsubscribe', { endpoint: sub('bilal').endpoint })).removed).toBe(1)
    await asUser(db, a, 'ali@example.com')
    await rpc(db, 'save_client', { name: 'Third client' })
    expect(await calls()).toHaveLength(0)
  })
})
