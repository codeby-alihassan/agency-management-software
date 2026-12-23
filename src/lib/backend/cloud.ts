import { createClient } from '@supabase/supabase-js'
import { type Backend, AppError, toAppError } from './types'

export function createCloudBackend(url: string, key: string): Backend {
  const sb = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'cos.auth' },
  })
  const signed = new Map<string, { url: string; exp: number }>()

  return {
    mode: 'cloud',
    async rpc<T>(name: string, p?: unknown): Promise<T> {
      const { data, error } = await sb.rpc(name, { p: p ?? {} })
      if (error) throw toAppError(error)
      return data as T
    },
    auth: {
      async user() {
        const { data } = await sb.auth.getSession()
        const u = data.session?.user
        return u ? { id: u.id, email: u.email ?? '' } : null
      },
      onChange(cb) {
        const { data } = sb.auth.onAuthStateChange((event) => {
          if (event !== 'TOKEN_REFRESHED') cb()
        })
        return () => data.subscription.unsubscribe()
      },
      async start(email) {
        const { error } = await sb.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } })
        if (error) throw new AppError(error.message, 'auth')
        return 'code_sent'
      },
      async verify(email, code) {
        const { error } = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' })
        if (error) throw new AppError(/expired|invalid/i.test(error.message) ? 'That code is wrong or has expired. Ask for a new one.' : error.message, 'auth')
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
