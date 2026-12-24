import { createClient } from '@supabase/supabase-js'
import { actingOwner } from '../acting'
import { loginEmail } from '../login'
import { type Backend, AppError, toAppError } from './types'

/** The `{ error }` message an edge function sent back, if it sent one. */
async function functionError(error: unknown, fallback: string) {
  try {
    const body = await (error as { context?: Response }).context?.json()
    if (body?.error) return String(body.error)
  } catch {
    // not JSON: use the fallback
  }
  return fallback
}

const wrongLogin = (e: { code?: string; message: string }) => e.code === 'invalid_credentials' || /invalid login credentials/i.test(e.message)

export function createCloudBackend(url: string, key: string): Backend {
  const sb = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'cos.auth' },
  })
  const signed = new Map<string, { url: string; exp: number }>()

  return {
    mode: 'cloud',
    async rpc<T>(name: string, p?: unknown): Promise<T> {
      const req = sb.rpc(name, { p: p ?? {} })
      const owner = actingOwner()
      const { data, error } = await (owner ? req.setHeader('x-acting-owner', owner) : req)
      if (error) throw toAppError(error)
      if (name === 'session' && data?.authenticated) {
        // read from the sign-in itself: it changes the moment a new password is
        // saved, while the copy inside the access token waits for the next refresh
        const { data: s } = await sb.auth.getSession()
        data.must_change_password = !!s.session?.user.user_metadata?.must_change_password
      }
      return data as T
    },
    auth: {
      async user() {
        const { data } = await sb.auth.getSession()
        const u = data.session?.user
        return u ? { id: u.id, email: u.email ?? '', mustChangePassword: !!u.user_metadata?.must_change_password } : null
      },
      onChange(cb) {
        const { data } = sb.auth.onAuthStateChange((event) => {
          if (event !== 'TOKEN_REFRESHED') cb()
        })
        return () => data.subscription.unsubscribe()
      },
      async signIn(login, password) {
        const email = loginEmail(login)
        let { error } = await sb.auth.signInWithPassword({ email, password })
        if (error && wrongLogin(error)) {
          // on a brand-new install the default admin login creates the first account
          const first = await sb.functions.invoke('logins', { body: { action: 'first_admin', login, password } })
          if (!first.error) ({ error } = await sb.auth.signInWithPassword({ email, password }))
        }
        if (error) throw new AppError(wrongLogin(error) ? 'Wrong username or password' : error.message, 'auth')
      },
      async changePassword(password) {
        const { error } = await sb.auth.updateUser({ password, data: { must_change_password: false } })
        if (error) throw new AppError(error.code === 'same_password' ? 'Choose a password different from the one you have now' : error.message, 'auth')
      },
      async setPassword(login, password) {
        const { error } = await sb.functions.invoke('logins', { body: { action: 'set_password', login, password } })
        if (error) throw new AppError(await functionError(error, "Couldn't save this password"), 'auth')
      },
      async signOut() {
        await sb.auth.signOut()
      },
    },
    files: {
      async upload(path, blob, mime) {
        const { error } = await sb.storage.from('files').upload(path, blob, { contentType: mime, upsert: false })
        if (error) throw new AppError(`Upload failed: ${error.message}`, 'upload')
      },
      async url(path) {
        const hit = signed.get(path)
        if (hit && hit.exp > Date.now()) return hit.url
        const { data, error } = await sb.storage.from('files').createSignedUrl(path, 3600)
        if (error || !data) throw new AppError("Couldn't open this file", 'file')
        signed.set(path, { url: data.signedUrl, exp: Date.now() + 55 * 60 * 1000 })
        return data.signedUrl
      },
      async remove(path) {
        await sb.storage.from('files').remove([path])
      },
    },
    subscribe(companyId, cb) {
      const ch = sb
        .channel(`changes:${companyId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'app', table: 'changes', filter: `company_id=eq.${companyId}` },
          (payload) => cb(String((payload.new as { entity?: string }).entity ?? '')),
        )
        .subscribe()
      return () => {
        sb.removeChannel(ch)
      }
    },
    push: {
      async init() {
        const { data, error } = await sb.functions.invoke('push', { body: { action: 'init' } })
        if (error || !data?.key) throw new AppError(await functionError(error, "Notifications aren't available right now"), 'push')
        return String(data.key)
      },
      async test(endpoint) {
        const { data, error } = await sb.functions.invoke('push', { body: { action: 'test', endpoint } })
        if (error) throw new AppError(await functionError(error, "Couldn't send the test"), 'push')
        if (!data?.ok) throw new AppError("The test didn't go through. Turn notifications off and on again.", 'push')
      },
    },
    ai: {
      async transcribe(path, lang) {
        const { data, error } = await sb.functions.invoke('transcribe', { body: { path, lang } })
        if (error) throw new AppError('Transcription is not available right now', 'ai')
        return data as { text: string; lang?: string }
      },
      async summarize(text) {
        const { data, error } = await sb.functions.invoke('summarize', { body: { text } })
        if (error) throw new AppError('Summaries are not available right now', 'ai')
        return data as { summary: string; title?: string }
      },
    },
  }
}
