// Web Push with nothing but WebCrypto: VAPID (RFC 8292) and aes128gcm (RFC 8188/8291).

type Bytes = Uint8Array<ArrayBuffer>

const enc = new TextEncoder()

export function b64u(bytes: Bytes | ArrayBuffer): string {
  let s = ''
  for (const b of new Uint8Array(bytes as ArrayBuffer)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function unb64u(s: string): Bytes {
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')), (c) => c.charCodeAt(0))
}

function concat(...parts: Bytes[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, bytes: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

export interface Subscription {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

/** Encrypts a message so only that browser can read it. `fixed` is for tests. */
export async function encrypt(text: string, p256dh: string, auth: string, fixed?: { salt: Bytes; keys: CryptoKeyPair }): Promise<Bytes> {
  const plain = enc.encode(text)
  if (plain.length > 3900) throw new Error('Message too long')
  const client = unb64u(p256dh)
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const keys = fixed?.keys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair)
  const server = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))
  const clientKey = await crypto.subtle.importKey('raw', client, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: clientKey }, keys.privateKey, 256))
  const ikm = await hkdf(unb64u(auth), shared, concat(enc.encode('WebPush: info\0'), client, server), 32)
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  // 0x02 marks the last (here: only) record
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(plain, new Uint8Array([2]))))
  // header: salt, record size 4096, key length, our public key
  return concat(salt, new Uint8Array([0, 0, 16, 0, server.length]), server, body)
}

export async function newVapidKeys(): Promise<{ publicKey: string; privateJwk: JsonWebKey }> {
  const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
  return {
    publicKey: b64u(await crypto.subtle.exportKey('raw', keys.publicKey)),
    privateJwk: await crypto.subtle.exportKey('jwk', keys.privateKey),
  }
}

export interface Vapid {
  publicKey: string
  privateJwk: JsonWebKey
  subject: string
}

export async function vapidHeader(endpoint: string, v: Vapid): Promise<string> {
  const part = (o: unknown) => b64u(enc.encode(JSON.stringify(o)))
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: v.subject }
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`
  const key = await crypto.subtle.importKey('jwk', v.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned))
  return `vapid t=${unsigned}.${b64u(sig)}, k=${v.publicKey}`
}

/** "gone" means the browser dropped this subscription and it should be forgotten. */
export async function send(sub: Subscription, payload: unknown, v: Vapid): Promise<'ok' | 'gone' | 'failed'> {
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: await vapidHeader(sub.endpoint, v),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high',
      },
      body: await encrypt(JSON.stringify(payload), sub.p256dh, sub.auth),
    })
    if (res.ok) return 'ok'
    if (res.status === 404 || res.status === 410) return 'gone'
    console.error('push refused', new URL(sub.endpoint).host, res.status, (await res.text()).slice(0, 200))
    return 'failed'
  } catch (e) {
    console.error('push failed', (e as Error).message)
    return 'failed'
  }
}
