# Company OS

The internal app for running the agency: money in and out, who owns what share,
profit splits the owners approve by hand, ideas recorded by voice, projects, tasks,
goals, meetings and decisions. It installs on phones as an app (PWA).

Nothing financial happens on its own. The app adds up what you enter and shows
what's left; every entry, split and payout is made and approved by an owner.

## Try it on this computer

```bash
npm install
npm run dev
```

Open http://localhost:5173. With no Supabase settings the app runs **on-device**:
the database lives inside this browser, nothing is sent anywhere, and the setup
wizard asks for your company name, the owners and their shares.

On-device mode is for trying things out. Two people can share one device with
**Settings → My profile → Switch to …**, but phones won't see each other's
entries. For that, connect Supabase.

## Go live with Supabase

Supabase holds the shared database, sign-in and file storage, so every owner's
phone stays in sync.

1. **Create a project** at supabase.com. Pick the region nearest to you (Mumbai or
   Singapore for Pakistan). Keep the database password somewhere safe.

2. **Create the database.** Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then from this folder:

   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

   This runs everything in `supabase/migrations`: the tables, the permission
   checks, the private `files` storage bucket and the live-update feed. The REST
   API can't reach the tables directly; every read and write goes through
   functions that check the person's role first.

3. **Set up sign-in by email code.** In the dashboard, open
   Authentication → Sign In / Providers → Email and make sure email sign-in is on.
   Then Authentication → Emails → **Magic Link** template: the app asks for a
   6-digit code, so put the code in the email, for example:

   ```html
   <h2>Your Company OS code</h2>
   <p>Enter this code to sign in: <strong>{{ .Token }}</strong></p>
   <p>It works for one hour. If you didn't ask for it, ignore this email.</p>
   ```

   Put the same code in the **Confirm signup** template too: someone signing in for
   the very first time gets that email instead of the Magic Link one.

   Under Authentication → URL Configuration, set **Site URL** to the address where
   you'll host the app. For more than a few emails an hour, add your own SMTP
   server under Authentication → Emails → SMTP Settings (Supabase's built-in
   sender is rate-limited).

4. **Point the app at your project.** Copy `.env.example` to `.env.local` and fill in
   the Project URL and the anon (public) key from Project Settings → API:

   ```bash
   VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon key>
   ```

   The anon key is safe in the browser; the database's own checks protect the data.
   Never put the `service_role` key in this file.

5. **Build and host it.**

   ```bash
   npm run build
   ```

   Upload the `dist/` folder to any static host (Cloudflare Pages, Netlify, Vercel,
   or your own server). Two things matter:
   - it must be served over **HTTPS**, or phones won't install it or allow the microphone;
   - unknown paths must fall back to `index.html` (Netlify: a `_redirects` file with
     `/* /index.html 200`; Cloudflare Pages and Vercel do this for single-page apps).

   On these hosts, set the two `VITE_…` values as build environment variables
   instead of committing `.env.local`.

6. **First sign-in.** Open the app, sign in with your email, and the setup wizard
   creates the company and makes you Admin. Invite your partner from
   **Settings → People**; when they sign in with that email they're linked to
   their owner profile. Only one company can be set up per project, so anyone else
   who signs in sees a "no access" page and none of your data.

## Voice notes: written version and short version (optional)

When the browser can write speech out live (Chrome on Android and desktop), voice
notes get their written version for free while you record. For other phones
(iPhone Safari, Firefox), the app sends the recording to the `transcribe` function
after saving it. A **Short version** button on long notes asks Claude for a title
and summary through the `summarize` function. Both are optional; without them,
voice notes still record and play.

Claude doesn't take audio, so writing notes out uses a separate speech-to-text
service. Any service with the Whisper-style `/audio/transcriptions` API works:

| Service | `STT_BASE_URL` | `STT_MODEL` |
| --- | --- | --- |
| OpenAI (default) | `https://api.openai.com/v1` | `whisper-1` |
| Groq | `https://api.groq.com/openai/v1` | `whisper-large-v3` |

Set the keys as Supabase secrets, then deploy the functions:

```bash
supabase secrets set STT_API_KEY=<speech-to-text key>
# only if you don't use OpenAI:
supabase secrets set STT_BASE_URL=https://api.groq.com/openai/v1 STT_MODEL=whisper-large-v3

supabase secrets set ANTHROPIC_API_KEY=<key from platform.claude.com>

supabase functions deploy transcribe
supabase functions deploy summarize
```

Both functions check that the caller is a signed-in member who can see ideas or
plans before they call a paid service, and `transcribe` only reads recordings
from the caller's own company. Each provider bills per use: speech-to-text per
minute of audio, Claude per note shortened. `summarize` uses Claude Opus 5.5 at
low effort; if a note is ever declined, the API retries it on a suitable model in
the same call.

## Install it on a phone

- **Android (Chrome):** open the app's address, then the ⋮ menu → **Install app**
  (or **Add to Home screen**).
- **iPhone (Safari):** open the address, tap **Share** → **Add to Home Screen**.

Long-press the installed icon for shortcuts: add a sale, add an expense, record an
idea. The app itself loads without a connection, but with Supabase the data
needs one to load and save.

## Backups

**Settings → Data → Download backup** saves money, projects, ideas, plans and
settings as one JSON file. Voice notes and attachments aren't in it; they stay in
the Supabase `files` bucket. Download one before big changes. Supabase's paid
plans also keep daily database backups.
Deleted items stay in **Settings → Data → Recently deleted** for 30 days, and
every change is listed in the change log there.

## Working on the code

```bash
npm run typecheck   # TypeScript
npm test            # database and money tests (runs the real SQL in PGlite)
npm run build       # production build into dist/
```

- `src/features/*`: one folder per area (money, projects, ideas, plan, settings, home).
- `src/lib/backend`: `local.ts` (PGlite in a web worker) and `cloud.ts` (Supabase)
  behind one interface, so both modes run the same SQL.
- `supabase/migrations`: the whole database, including the permission checks.
  Files ending in `_supabase_only.sql` are skipped on-device.
- `supabase/functions`: the two optional voice-note functions (Deno).
- `docs/PLAN.md`: the product plan the app was built from.
