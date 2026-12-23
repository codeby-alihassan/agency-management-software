// Shared bits for the Company OS edge functions.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

/**
 * A Supabase client that acts as the signed-in caller, so storage rules and the
 * app's own permission checks apply to them. Throws 401/403 if they aren't an
 * active member who can see ideas or plans.
 */
export async function caller(req: Request): Promise<{ sb: SupabaseClient; companyId: string }> {
  const auth = req.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) throw new HttpError(401, 'Sign in first')
  const key = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: user, error: userError } = await sb.auth.getUser(auth.slice(7))
  if (userError || !user.user) throw new HttpError(401, 'Sign in first')
  const { data, error } = await sb.rpc('ai_check', { p: {} })
  if (error || !data?.company_id) throw new HttpError(403, "You don't have permission to do this")
  return { sb, companyId: String(data.company_id) }
}

/** Wraps a handler with CORS, POST-only and error handling. */
export function serve(handler: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
    try {
      return await handler(req)
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status)
      console.error(e)
      return json({ error: 'Something went wrong' }, 500)
    }
  })
}
