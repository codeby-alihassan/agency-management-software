// Sends phone notifications (Web Push).
//
// Called by the database after a change, with the x-push-secret header:
//   { audit_id } or { notification_id }
// Called by the app, signed in:
//   { action: "init" }             makes the keys on first use, returns the public key
//   { action: "test", endpoint? }  sends a test to the caller's own devices
import { admin, HttpError, json, serve, signedIn } from '../_shared/http.ts'
import { compose, personal, type Item, type Payload } from './message.ts'
import { b64u, newVapidKeys, send, type Subscription, type Vapid } from './webpush.ts'

const APP_URL = Deno.env.get('APP_URL') ?? 'https://agency-management-software.vercel.app'

interface Config {
  vapid_public?: string | null
  vapid_private_jwk?: JsonWebKey | null
  hook_secret?: string | null
  function_url?: string | null
  subject?: string | null
}

async function rpc<T>(name: string, p: unknown = {}): Promise<T> {
  const { data, error } = await admin().rpc(name, { p })
  if (error) throw new Error(`${name}: ${error.message}`)
  return data as T
}

/** Fills in whatever is missing. The database keeps the first keys, so two calls at once agree. */
async function init(): Promise<Config> {
  const url = `${Deno.env.get('SUPABASE_URL')}/functions/v1/push`
  const cfg = await rpc<Config>('push_config_get')
  if (cfg.vapid_public && cfg.vapid_private_jwk && cfg.hook_secret && cfg.function_url === url && cfg.subject) return cfg
  const keys = await newVapidKeys()
  return rpc<Config>('push_config_init', {
    vapid_public: keys.publicKey,
    vapid_private_jwk: keys.privateJwk,
    hook_secret: b64u(crypto.getRandomValues(new Uint8Array(32))),
    function_url: url,
    subject: APP_URL,
  })
}

function vapid(cfg: Config): Vapid {
  if (!cfg.vapid_public || !cfg.vapid_private_jwk) throw new HttpError(503, 'Notifications are not set up yet')
  return { publicKey: cfg.vapid_public, privateJwk: cfg.vapid_private_jwk, subject: cfg.subject ?? APP_URL }
}

async function deliver(jobs: { subs: Subscription[]; payload: Payload }[], v: Vapid) {
  const out = { ok: new Set<string>(), gone: new Set<string>(), failed: new Set<string>() }
  await Promise.all(jobs.flatMap(({ subs, payload }) => subs.map(async (s) => out[await send(s, payload, v)].add(s.id))))
  if (out.ok.size + out.gone.size + out.failed.size) {
    await rpc('push_report', { ok: [...out.ok], gone: [...out.gone], failed: [...out.failed] })
  }
  return { ok: out.ok.size, gone: out.gone.size, failed: out.failed.size }
}

function forOne(n: { title: string; body?: string | null; link: string; tag: string }): Payload {
  const { title, body, icon } = personal(n)
  return { title: title.slice(0, 120), body: body.slice(0, 400), link: n.link, tag: n.tag, icon }
}

async function sameSecret(a: string, b: string) {
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  const [x, y] = await Promise.all([hash(a), hash(b)])
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0
}

interface Deliveries {
  currency?: string
  number_format?: string
  recipients: {
    subscriptions: Subscription[]
    item?: Item
    more?: number
    own?: boolean
    notification?: { title: string; body?: string | null; link: string; tag: string }
  }[]
}

serve(async (req) => {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>

  const secret = req.headers.get('x-push-secret')
  if (secret) {
    const cfg = await rpc<Config>('push_config_get')
    if (!cfg.hook_secret || !(await sameSecret(secret, cfg.hook_secret))) throw new HttpError(401, 'Not allowed')
    const d = await rpc<Deliveries>('push_deliveries', { audit_id: body.audit_id, notification_id: body.notification_id })
    const jobs = d.recipients.map((r) => ({
      subs: r.subscriptions,
      payload: r.notification
        ? forOne(r.notification)
        : compose(r.item!, r.more ?? 0, d.currency ?? 'PKR', d.number_format, r.own),
    }))
    return json(await deliver(jobs, vapid(cfg)))
  }

  // From the app: only someone who belongs to the company
  const sb = await signedIn(req)
  const { data: prefs, error } = await sb.rpc('push_prefs', { p: {} })
  if (error || !prefs?.member_id) throw new HttpError(403, "You don't have permission to do this")

  if (body.action === 'init') return json({ key: (await init()).vapid_public })

  if (body.action === 'test') {
    const cfg = await init()
    const subs = await rpc<Subscription[]>('push_targets', {
      member_id: prefs.member_id,
      endpoint: typeof body.endpoint === 'string' ? body.endpoint : '',
    })
    if (!subs.length) throw new HttpError(400, 'Turn on notifications on this device first')
    const payload = { title: '🎉 Notifications chal rahi hain', body: 'Company mein har kaam ki khabar isi tarah aayegi.', link: '/settings/notifications', tag: 'test', icon: 'bell' as const }
    return json(await deliver([{ subs, payload }], vapid(cfg)))
  }

  throw new HttpError(400, 'Unknown action')
})
