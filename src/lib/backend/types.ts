export type Mode = 'local' | 'cloud'

export interface AuthUser {
  id: string
  email: string
}

export interface Backend {
  mode: Mode
  rpc<T = unknown>(name: string, p?: unknown): Promise<T>
  auth: {
    user(): Promise<AuthUser | null>
    onChange(cb: () => void): () => void
    /** cloud: emails a 6-digit code. local: signs in on this device at once. */
    start(email: string): Promise<'code_sent' | 'signed_in'>
    verify(email: string, code: string): Promise<void>
    signOut(): Promise<void>
  }
  files: {
    upload(path: string, blob: Blob, mime: string): Promise<void>
    url(path: string): Promise<string>
    remove(path: string): Promise<void>
  }
  /** Calls back with the entity name whenever someone in the company changes something. */
  subscribe(companyId: string, cb: (entity: string) => void): () => void
  /** Optional server features (transcription, summaries). */
  ai?: {
    transcribe(path: string, lang?: string): Promise<{ text: string; lang?: string }>
    summarize(text: string): Promise<{ summary: string; title?: string }>
  }
}

export class AppError extends Error {
  code: string
  constructor(message: string, code = 'error') {
    super(message)
    this.code = code
  }
}

const friendly: Record<string, string> = {
  '42501': "You don't have permission to do this.",
  '28000': 'You are signed out. Sign in again.',
  '40001': 'Someone else changed this just now. Reload it and try again.',
  '23505': 'That already exists.',
  '22P02': 'Some of the details are in the wrong format.',
  '23503': 'This is linked to something that no longer exists.',
  '23514': 'Some of the numbers are not allowed. Check the amounts and try again.',
}

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e
  const anyE = e as { message?: string; code?: string }
  const code = anyE?.code ?? 'error'
  const msg = anyE?.message ?? String(e)
  if (code === 'P0001') return new AppError(msg, code)
  if (code === '40001' || code === '28000' || code === '42501') {
    return new AppError(msg && !/^permission denied/.test(msg) ? msg : friendly[code], code)
  }
  if (friendly[code]) return new AppError(friendly[code], code)
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return new AppError("Can't reach the server. Check your connection.", 'offline')
  return new AppError(msg || 'Something went wrong.', code)
}
