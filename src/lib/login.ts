// People sign in with a username (like "admin123") or an email, plus a password.
// The sign-in service needs an email address, so a username is stored as an
// address on this domain. It never receives mail. supabase/functions/logins
// uses the same rule.
export const LOGIN_DOMAIN = 'company-os.local'

export function loginEmail(login: string) {
  const clean = login.trim().toLowerCase()
  return clean.includes('@') ? clean : `${clean}@${LOGIN_DOMAIN}`
}

/** What to show for a login: the username, or the email for a real address. */
export function loginName(email: string | null | undefined) {
  if (!email) return ''
  return email.endsWith(`@${LOGIN_DOMAIN}`) ? email.slice(0, -LOGIN_DOMAIN.length - 1) : email
}

/** A username of letters, digits, dots, dashes or underscores, or an email. */
export function loginProblem(login: string): string | null {
  const l = login.trim()
  if (!l) return 'Enter a username'
  if (l.includes('@')) return /^\S+@\S+\.\S+$/.test(l) ? null : 'That email looks wrong'
  return /^[a-z0-9._-]{3,40}$/i.test(l) ? null : 'Use at least 3 letters or numbers, no spaces'
}

export const MIN_PASSWORD = 8
