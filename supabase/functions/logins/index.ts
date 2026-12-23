// Sign-in by username (or email) and password. No email is ever sent, so the
// app works without an SMTP server.
//
// Body { action: "first_admin", login, password }
//   Only on a brand-new install (no company set up yet): the default login
//   admin123 / password.admin creates the first account. The app then makes
//   that person choose their own password before anything else opens.
//
// Body { action: "set_password", login, password }   (signed in)
//   Someone who can manage people gives a teammate a login, or a new temporary
//   password when they forget theirs. The teammate chooses their own after
//   signing in with it.
import { admin, HttpError, json, serve, signedIn } from '../_shared/http.ts'

const DEFAULT_LOGIN = 'admin123'
const DEFAULT_PASSWORD = 'password.admin'
// Usernames without "@" become addresses on this domain. It never receives mail.
const LOGIN_DOMAIN = 'company-os.local'

function loginEmail(login: string) {
  const clean = login.trim().toLowerCase()
  return clean.includes('@') ? clean : `${clean}@${LOGIN_DOMAIN}`
}

/** Creates the sign-in account, or gives the existing one this password. */
async function setLogin(email: string, password: string) {
  const sb = admin()
  const { data: id, error } = await sb.rpc('login_user_id', { p: { email } })
  if (error) throw new Error(`login_user_id: ${error.message}`)
  // they choose their own password after the first sign-in
  const attrs = { password, email_confirm: true, user_metadata: { must_change_password: true } }
  const res = id ? await sb.auth.admin.updateUserById(String(id), attrs) : await sb.auth.admin.createUser({ email, ...attrs })
  if (res.error) {
    console.error('could not save login', res.error.status, res.error.message)
    if (/password/i.test(res.error.message)) throw new HttpError(400, res.error.message)
    throw new HttpError(502, 'Could not save this login')
  }
}

serve(async (req) => {
  const body = (await req.json().catch(() => ({}))) as { action?: unknown; login?: unknown; password?: unknown }
  const login = typeof body.login === 'string' ? body.login.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!login || !password) throw new HttpError(400, 'Enter a username and a password')

  if (body.action === 'first_admin') {
    const { data: open, error } = await admin().rpc('login_setup_open')
    if (error) throw new Error(`login_setup_open: ${error.message}`)
    // the same answer for every refusal, so it says nothing about the install
    if (!open || login.toLowerCase() !== DEFAULT_LOGIN || password !== DEFAULT_PASSWORD) {
      throw new HttpError(401, 'Wrong username or password')
    }
    await setLogin(loginEmail(DEFAULT_LOGIN), DEFAULT_PASSWORD)
    return json({ ok: true })
  }

  if (body.action === 'set_password') {
    if (password.length < 8) throw new HttpError(400, 'Use at least 8 characters for the password')
    if (password === DEFAULT_PASSWORD) throw new HttpError(400, 'Choose a password other than the default one')
    const sb = await signedIn(req)
    const email = loginEmail(login)
    const { error } = await sb.rpc('login_target', { p: { email } })
    if (error) {
      if (error.code === '42501') throw new HttpError(403, "You don't have permission to manage people")
      throw new HttpError(400, error.message)
    }
    await setLogin(email, password)
    return json({ ok: true })
  }

  throw new HttpError(400, 'Unknown action')
})
