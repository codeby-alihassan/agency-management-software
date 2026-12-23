# Company OS — Product & Technical Plan

> **Status:** Draft v0.1 for review · 23 Dec 2026 · Nothing is built yet.
> Once you approve this plan (with your changes), it becomes the build blueprint.
> Working name: **Company OS** (can be renamed anytime).

---

## 1. What I understood

You are a software agency (2+ owners, Pakistan, PKR) that builds and sells software. You want **one private workspace that runs the whole company**, not just an accounting or project tool.

| Your need | What it becomes in the app |
|---|---|
| Company configuration | Company profile, branding, currency, fiscal year, accounts, categories |
| Owners | Add/remove owners, profiles, permissions, ownership % and profit-share %, with full history |
| Finance | Manually record sales, expenses, extra costs, credit, borrowed money, repayments, transfers. Full history. "Remaining after expenses" calculated. **You** decide reserve vs. owner payouts |
| Ideas & innovation | Ideas as text or voice, transcripts, attachments, categories, statuses. One owner records, the other listens or reads |
| Planning | Upcoming projects, goals, tasks, deadlines, meetings, development plans, strategies |
| Sync | One central database with live sync on every device |
| PWA | Works in desktop browsers, installs on phones like a real app |
| UI | Clean, premium, fully animated, never crowded, excellent on mobile |
| Dashboard | Sales, expenses, cash, profit, owner distribution, active projects, pending payments, ideas, upcoming plans |

### Guiding principles

1. **You decide, the system calculates.** Nothing financial is posted, split or distributed automatically. The app shows the math and pre-fills suggestions (default split, default reserve %), and you confirm. Recurring bills only *remind* you.
2. **Money always adds up.** Internally a double-entry ledger (every entry must balance). In the UI there is no accounting jargon: just "Sale", "Expense", "Loan".
3. **History is never lost.** Financial records are never hard-deleted. Every change is versioned (who, when, old → new). Settled records are locked; corrections are made with adjustments.
4. **Everything is linked.** A sale links to a client and project; an idea can become a project; a meeting creates tasks; a goal tracks real revenue.
5. **Simple on the surface, deep underneath.** 5 main sections, progressive disclosure, quick-add from anywhere.

---

## 2. Assumptions (please confirm or correct)

- **Base currency PKR.** Some clients may pay in USD (Upwork, Payoneer, Wise), so every entry can carry its original currency + exchange rate; all reports are in PKR.
- **2 owners today**, but the system supports any number of owners and, later, employees with limited access.
- **Cash basis:** a sale counts toward profit when the money is actually received, so you never distribute money that hasn't arrived. Unpaid amounts appear as *Pending payments*.
- **English UI first.** Voice notes in Urdu / Hindi / English / mixed are transcribed. A full Urdu (RTL) UI is a later option.
- **Managed cloud hosting** (Supabase + Vercel or Cloudflare) is acceptable: about $25–40/month for production-grade hosting with backups. Free tiers are fine for the testing stage.
- **Invite-only:** nobody can sign up on their own.

---

## 3. The map: 5 sections

```
Home       dashboard · needs attention · activity
Money      overview · history · accounts · owners & distributions · loans & credit · reserve · bills · reports
Projects   pipeline · projects · clients · products
Ideas      idea board · voice notes · research · raw strategies
Plan       today · tasks · calendar · goals · meetings & decisions · plans & strategy docs

Global:    (+) quick add · search / command palette · notifications · settings (via profile)
```

**Strategies:** raw strategy *ideas* live in **Ideas**; once adopted they are promoted to a **Plan** document (strategy, roadmap, development plan).

---

## 4. Modules in detail

### 4.1 Company & settings

- **Setup wizard** on first login, in 5 steps: company profile → owners & shares → money accounts (with opening balances) → categories (pre-filled, editable) → invite partners.
- **Company profile:** name, legal name, logo, address, phone, email, website, NTN/registration (optional), base currency, fiscal-year start, timezone (Asia/Karachi), number format (`1,00,000` lakh style or `100,000`), date format.
- **Custom lists:** income categories, expense categories, project types, idea categories & statuses, task statuses, tags.
- **Appearance:** light / dark / system, accent color, density (comfortable / compact).
- **Privacy mode:** one tap blurs every amount on screen (for using the app in public).
- **Data:** export everything (Excel / CSV / JSON), import opening data from CSV, backup status.
- **Integrations:** transcription & AI on/off, push notifications, email; Google Calendar later.

### 4.2 Owners, users, roles & sharing rules

Three separate concepts:

- **Owner (partner):** a stakeholder with ownership % and profit-share %. Can exist without a login (for example a silent partner).
- **User:** a person who logs in. An owner is usually also a user.
- **Role:** what a user can see and do.

**Owner profile:** photo, name, title, contact, joined date, ownership %, profit-share %, payout preference (a label such as "Meezan Bank"; no full account numbers needed), status, and a personal statement (see 4.3).

**Sharing rules (versioned):**
- A *share-rule version* is a set of percentages effective from a date. Changing percentages creates a new version; past distributions keep the old percentages.
- Must total exactly 100% (validated).
- Ownership % and profit-share % may differ (for example 50/50 ownership, 60/40 profit this year).
- **Per-project override** (optional): for example Owner A brought the client, so 60/40 on that project only.
- **Default reserve suggestion** (for example 10%): only pre-filled, never enforced.

**Adding / removing owners:**
- *Add:* invite → set shares through a new rule version with an effective date.
- *Remove:* deactivate (never delete). A final settlement screen shows what the company owes them or they owe the company; a new rule version redistributes their share. History stays intact.

**Roles** (customizable permission matrix: module × view / create / edit / delete / approve):

| Role | Typical access |
|---|---|
| Admin owner | Everything, including security, owners and permissions |
| Owner | Everything except security settings (configurable) |
| Manager | Projects, planning, ideas; finance view-only or hidden |
| Accountant | Finance only |
| Team member | Assigned projects & tasks, ideas; no finance |
| Viewer | Read-only |

Finance data is protected **in the database** (row-level security), not just hidden in the UI: a team member's device never even receives financial rows.

**Optional governance** (off by default): require partner approval for distributions, owner/share changes, expenses above a set amount, or voiding entries. Requests appear in *Needs attention* with a push notification.

### 4.3 Money

**Money accounts:** where money physically sits: cash in hand, banks (Meezan, HBL…), JazzCash / Easypaisa, Payoneer / Wise (USD), etc. Each has an opening balance, a live balance and transfers between accounts.

**Transaction types (what you record → what it does):**

| You record | Example | Effect |
|---|---|---|
| Sale / income | Client paid 30,000 for the POS project | Cash ↑, profit ↑ |
| Expense / additional cost | Hosting 5,000 (on a project, or general overhead) | Cash ↓, profit ↓ |
| Borrowed money | Took 50,000 from a friend or an owner | Cash ↑, debt ↑ (not profit) |
| Loan repayment | Repaid 10,000 | Cash ↓, debt ↓ |
| Credit given | Lent 20,000 to someone | Cash ↓, receivable ↑ |
| Credit returned | Got 5,000 back | Cash ↑, receivable ↓ |
| Owner investment | Owner put 100,000 into the company | Cash ↑, owner capital ↑ |
| Owner advance | Owner took 3,000 in advance | Cash ↓, deducted from their next share |
| Transfer | Bank → cash 10,000 | Moves money between accounts |
| Distribution payout | Paid Owner A their share | Cash ↓, owed-to-owner ↓ |
| Reserve add / release | Put 2,500 in reserve | Earmarks money (cash unchanged) |
| Adjustment / opening balance | Corrections | Balanced correction |

Every entry carries: date, amount, currency (+ rate if not PKR), account, category, links (client / project / product / owner / loan / milestone), note, reference no., receipt photos and attachments, tags, created by. Loans and credit also track the counterparty, due date and running balance.

**Bills to pay:** unpaid bills and recurring items (hosting, domains, subscriptions, salaries, loan installments) with due dates. On the due date you get a reminder with one-tap *Record now* (pre-filled). Never auto-posted.

**Fast entry:** (+) → choose type (big icon grid) → amount keypad (supports math such as `30000-5000`) → smart defaults (last account, today, suggested project) → Save. Target: under 10 seconds.
Optional **voice entry**: say "Received 30 thousand from Ahmed for POS in Meezan" → AI fills a *draft* → you review and confirm. Never auto-saved.

**Financial history:** one timeline, filterable by type, date, account, project, client, owner, category and tag, with search and running balances. Each entry shows its full change history.

Edit rules:
- *Unsettled* entries: editable, every edit versioned.
- *Settled* entries (included in a confirmed distribution): locked. Correct them with an adjustment (which flows into the next distribution) or by reopening the distribution (needs permission or approval).
- *Delete* = void: the entry stays visible (struck through), is excluded from totals, and requires a reason.

#### Distribution: the key flow

The **Distribute profit** wizard:

1. **Scope:** a project, a date range, or "everything undistributed". The app gathers all *unsettled* income and expenses in that scope (you can untick items).
2. **The math:** income − expenses = net profit.
3. **Reserve:** a % or a fixed amount, pre-filled with your default, editable, can be 0.
4. **Split:** owner shares pre-filled from the sharing rule (or project override). Every number is editable and must add up to the distributable amount. Advances already taken by an owner are shown and deducted.
5. **Review & confirm:** creates the distribution record. If approvals are on, partners approve first.
6. **Pay out:** mark each owner's share as paid (in full or partially) from an account, whenever you actually pay.

Worked example (your example):

| | PKR |
|---|---|
| Sale (POS project) | 30,000 |
| Expenses | −5,000 |
| **Net profit** | **25,000** |
| Reserve (you chose 10%) | −2,500 |
| **Distributable** | **22,500** |
| Owner A (50%) | 11,250 − 3,000 advance = **8,250 payable** |
| Owner B (50%) | **11,250 payable** |

- **Rounding:** shares are calculated to the paisa with the largest-remainder method, so totals always match exactly. Leftover paisa go to the reserve (configurable).
- **Loss:** if net is negative, the wizard shows it and offers: carry forward, cover from reserve, or owners contribute. Nothing is automatic.

**Owner statement:** a running account per owner: capital invested, shares earned, paid out, advances, loans they gave the company, and the balance (company owes them / they owe the company). Downloadable as PDF. This keeps partners fully transparent with each other.

**Reserve:** balance plus history of additions and releases. Named funds (Emergency, Tax, Equipment) with targets are a later option.

**Cash position: whose money is it?**
Total cash in all accounts, broken down as a simple stacked bar, so nobody mistakes borrowed money for profit:

> Cash 180,000 = Reserve 40,000 · Owed to owners 22,500 · Undistributed profit 47,500 · Borrowed 50,000 · Owner capital 20,000
> (minus credit given out and owner advances, when there are any)

**Reports:** profit & loss (month / quarter / year, compare periods), cash flow, expenses by category, income by client / project / product, project profitability, owner statements, distribution history, loans & credit, pending-payment aging, reserve history. Export to PDF / Excel / CSV. An *accountant view* (trial balance, general ledger) is available for anyone who needs it.

### 4.4 Projects, clients, products

- **Clients:** person or company, contacts, country, source (referral, Upwork, Fiverr, LinkedIn, direct), notes, all their projects and payments, lifetime value.
- **Pipeline (deals):** board of Lead → Proposal sent → Negotiation → Won / Lost, with expected value and probability → a forecast of upcoming income. *Won* converts into a project.
- **Projects:** client, type (custom build, product sale / license, SaaS subscription, maintenance retainer, internal), status (Planned → Active → On hold → Delivered → Maintenance → Closed), contract value & currency, start date & deadline, lead owner & team, description, links (repo, staging, live, Figma, docs), files.
  - **Payment milestones** (for example 50% advance, 30% beta, 20% delivery) with due dates. **Pending payments** = contract − received, overdue highlighted. Recording a payment = a sale entry linked to the milestone.
  - **Profitability:** received, expenses, net, margin.
  - Linked tasks, meetings, notes and ideas.
- **Products:** your repeatable products (for example a POS or a school system): pricing model (one-time license / subscription / custom), price list, number sold, revenue per product, active subscriptions and renewals.

### 4.5 Ideas & Innovation Lab

- **Idea fields:** title, type (App idea, SaaS concept, Software product, Business opportunity, Research, Strategy, Improvement), category & tags, status (New → Discussing → Researching → Validated → Planned → In development → Launched / Parked / Rejected), priority, rich-text description, voice notes, attachments (images, PDFs, screenshots), links, market & competitor notes, estimates (effort, cost, revenue potential), optional ICE score (Impact × Confidence × Ease) for ranking.
- **Views:** board by status (drag & drop), list, cards; filter by type, category, author and status; an *Unheard* filter.
- **Voice notes:**
  - Record from anywhere (hold the + button), pause / resume, live waveform, up to about 30 minutes.
  - Works offline: the recording is saved on the device and uploads automatically when back online.
  - Automatic transcription (Urdu / Hindi / English / mixed). Transcript is editable. Optional: a clean English version, a short AI summary and extracted action points.
  - Player: waveform, seek, 1× / 1.5× / 2× speed, tap a transcript sentence to jump to that moment.
  - **"Heard by" receipts:** you see whether your partner has listened; your partner sees an *unheard* badge and gets a push notification ("Ali recorded a new idea · 2:14").
  - Transcripts are included in global search.
- **Discussion:** a thread on every idea with text **or voice replies**, @mentions and votes, so owners can debate ideas asynchronously.
- **Convert:** idea → project / task / plan document / goal, keeping the link back to the original idea.

### 4.6 Plan (planning & productivity)

- **Tasks:** title, description, assignees, due date/time, priority, status, checklist / subtasks, labels, attachments, comments, links to a project / idea / goal / meeting, recurring tasks. Views: **Today**, list, board, calendar. Swipe to complete on mobile.
- **Calendar:** one calendar for meetings, task and project deadlines, payment milestones, bill reminders, loan due dates and goal deadlines. Month / week / agenda views. Two-way Google Calendar sync later.
- **Goals:** measurable business goals, for example "Revenue 1,500,000 PKR in Q1". Progress is calculated from real finance data, or from manual metrics ("launch 2 products"). Key results, owner, deadline, status, linked tasks and projects.
- **Meetings & decisions:** agenda, attendees, notes, optional voice recording → transcript + summary. Action items become tasks in one tap. Decisions go into a **Decision log** (what was decided, when, by whom), which is very useful between partners.
- **Plans & strategy docs:** rich documents (headings, checklists, tables, images) for development plans, company strategy, roadmaps and SOPs. Status: draft / active / archived. A roadmap (timeline) view of milestones across plans.

### 4.7 Home dashboard

Header: greeting, period switch (this month / quarter / year / custom), privacy toggle.

1. **Needs attention** (shown only when something needs you): overdue client payments, profit ready to distribute, unheard voice notes, tasks due today, bills due, approvals waiting.
2. **KPI cards:** Sales · Expenses · Net profit · Available cash, each with change vs. the previous period, a mini trend line and an animated count-up.
3. **Cash position** bar (whose money the cash is).
4. **Owners:** each owner's share %, earned this period, paid, balance due.
5. **Revenue vs. expenses** chart (last 12 months).
6. **Pending payments:** total, overdue, next 3 due.
7. **Active projects:** progress, deadline, health.
8. **Ideas:** newest ideas, unheard voice notes, count by status.
9. **Upcoming (7 days):** meetings, deadlines, payments due.
10. **Goals** progress rings · **Recent activity**.

Every card opens its detailed page. Later, each user can reorder and hide cards.

### 4.8 Cross-cutting features

- **Quick add (+):** Sale, Expense, Voice idea, Task, Meeting, more… Also available as app-icon shortcuts (long-press the installed app icon → "Record idea", "Add expense").
- **Global search & command palette** (`Ctrl/⌘ K` or the search icon): searches everything including voice transcripts; jump to any page; run actions ("new expense").
- **Notifications:** in-app inbox + push (Android, and iPhone when installed, iOS 16.4+) + optional email digest. Per-user preferences.
- **Activity feed:** who did what, and when.
- **Comments, @mentions, attachments** on every major record.
- **Audit log** (admins): every change with before / after values.
- **Trash:** deleted items can be restored for 30 days (finance items are voided, never purged).
- **Share target** (Android): share a link or screenshot from any app straight into Ideas.

---

## 5. UI / UX plan

### 5.1 Navigation

**Desktop / tablet (≥ 1024 px)**
- Left sidebar (collapsible to icons): Home, Money, Projects, Ideas, Plan; each expands to its sub-pages. Settings and profile at the bottom.
- Top bar: search, quick add, notifications, sync status, profile.
- Records open in a **side panel** (slide-over) so you never lose your place; full page on demand.

**Mobile (< 768 px)**
- Bottom tab bar: **Home · Money · Projects · Ideas · Plan**.
- Floating **+** button for quick add; long-press it for instant voice recording.
- Inside each tab: a section home with large cards and a horizontal chip bar for sub-pages (e.g. Money: Overview · History · Owners · Loans · Reports).
- Forms and details in **bottom sheets** (drag down to close), swipe actions on list rows, pull to refresh, sticky headers, large touch targets, safe-area aware (notch, home bar), haptic feedback on Android.

**Full sitemap**

```
Home
Money
 ├ Overview (cash position, KPIs, ready-to-distribute)
 ├ History (all transactions)
 ├ Accounts (cash, banks, wallets, transfers)
 ├ Owners (statements, sharing rules)
 ├ Distributions (wizard, history, payouts)
 ├ Loans & credit
 ├ Reserve
 ├ Bills & reminders
 └ Reports
Projects
 ├ Pipeline (deals)
 ├ Projects → overview · payments · expenses · tasks · files · notes
 ├ Clients
 └ Products
Ideas
 ├ Board / list / cards
 ├ Voice notes (all, unheard)
 └ Idea → details · voice · discussion · research · convert
Plan
 ├ Today
 ├ Tasks (list / board)
 ├ Calendar
 ├ Goals
 ├ Meetings & decision log
 └ Plans & strategy docs
Settings
 ├ Company · Owners & shares · Users & roles · Accounts · Categories
 └ Notifications · Appearance · Integrations · Data & backup · Security · Audit log
```

### 5.2 Visual design direction

- Calm, premium, "financial-grade": warm neutral base, one confident accent color, generous whitespace, soft layered surfaces, 14–16 px rounded cards, hairline borders, subtle shadows, frosted top bar and tab bar.
- Typography: one modern sans-serif with **tabular figures** for all money (digits line up); large bold numbers for key figures.
- Semantic colors used sparingly: income green, expense rose, pending amber, info blue.
- Dark mode designed with equal care (not just inverted).
- One consistent line-icon set; friendly empty states with one clear action.
- Before building screens I will prepare **2–3 style directions** (colors, type, card style) as a preview; you pick one.

### 5.3 Motion design

- **Page transitions:** tabs cross-fade with a slight slide; drill-down pages push / pop like a native app; swipe-back gesture.
- **Shared elements:** a card smoothly expands into its detail page.
- **Micro-interactions:** numbers count up, charts draw in, lists stagger in, checkboxes tick with a drawn check, buttons press-scale, success toasts, recording pulse with live waveform, spring physics when dragging on boards.
- **Perceived speed:** skeleton loaders instead of spinners; optimistic updates (the UI reacts instantly).
- **Rules:** animate only transform / opacity for 60 fps on mid-range Android phones; honour the system "reduce motion" setting.

### 5.4 Key flows (tap targets)

- **Add a sale:** + → Sale → amount → (project suggested) → Save. 4 taps.
- **Record an idea:** hold + → speak → release → title suggested from the transcript → Save.
- **Distribute profit:** Money → "25,000 ready to distribute" → review → set reserve → Confirm.
- **Hear a partner's idea:** notification → idea opens → play or read transcript → reply by voice.

---

## 6. Technical architecture

### 6.1 Stack and reasons

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + TypeScript, Vite, single-page PWA | Private app behind login (no SEO needed), so a SPA gives instant app-like navigation, the simplest offline support and the smoothest transitions |
| Routing | TanStack Router | Type-safe routes, nested layouts, route-level data loading |
| Data & cache | TanStack Query, persisted to IndexedDB | Caching, optimistic updates, offline reading |
| UI kit | Tailwind CSS v4 + shadcn/ui (Radix primitives) | Accessible, fully customizable premium components |
| Animation | Motion (Framer Motion) + View Transitions API | Page transitions, shared layouts, gestures |
| Forms | React Hook Form + Zod | Same validation rules on client and server |
| Charts | Recharts | Clean, animated charts |
| Rich text | Tiptap | Docs, idea descriptions, meeting notes |
| Drag & drop | dnd-kit | Boards (ideas, tasks, pipeline) |
| Bottom sheets | Vaul | Native-feeling mobile sheets |
| Backend | **Supabase**: PostgreSQL, Auth, Storage, Realtime, Edge Functions | One managed central database; real SQL for accuracy and reporting; row-level security; live sync; private file storage for voice notes and receipts |
| Money logic | PostgreSQL functions | Each financial operation is one all-or-nothing database transaction; balance rules enforced by the database itself |
| PWA | vite-plugin-pwa (Workbox) | Install, offline shell, background sync, push, app shortcuts |
| Transcription | Whisper-class speech-to-text API, called from an Edge Function | Good Urdu / Hindi / English support; API keys never reach the browser |
| AI (optional) | Claude (Haiku 5.5) | Summaries, action items, voice-to-entry drafts; always drafts you confirm |
| Push | Web Push (VAPID) from Edge Functions | Android and installed iPhone apps |
| Scheduling | pg_cron | Reminders, digests, recurring checks |
| Hosting | Vercel or Cloudflare Pages + Supabase | Global CDN, HTTPS, no servers to maintain |
| Monitoring | Sentry + Supabase logs | Catch errors before you notice them |
| Testing | Vitest, pgTAP, Playwright | Unit, database (finance + security), end-to-end on phone and desktop sizes |

**Alternatives considered:** Next.js (good, but server rendering adds nothing to a private app and makes offline and transitions harder); Firebase (a NoSQL database is a poor fit for ledgers and reports); a custom Node server (more to maintain, no benefit at your scale).

### 6.2 Architecture

```
 Phone (installed PWA) ─┐                              ┌─ PostgreSQL: all data, row-level security, ledger functions
 Laptop browser ────────┼── HTTPS + WebSocket ── Supabase ─ Auth: invite-only, 2FA
 Tablet ────────────────┘                              ├─ Storage: voice notes, receipts, files (private)
   service worker:                                     ├─ Realtime: live updates to every device
   app shell · offline cache ·                         ├─ Edge Functions: transcribe, AI, push, exports
   upload queue · push                                 └─ pg_cron: reminders, digests
                                                                │
                                          Speech-to-text API · Claude API · Web Push
```

### 6.3 Sync & offline

- Every device subscribes to live database changes: when a partner adds something, your screen updates within about a second.
- **Optimistic UI:** your action appears instantly and is confirmed by the server in the background; a clear message appears if it fails.
- **Offline:** the app opens and shows the last-synced data. Voice recordings, ideas, tasks and draft entries are queued and sent automatically when back online ("2 items waiting to sync"). Financial entries made offline are submitted when online and validated by the server (permissions, locked records).
- **Conflicts:** every record has a version. If two people edit the same record, the second person sees "This changed — review" instead of silently overwriting.

### 6.4 Money accuracy rules

- Amounts stored as **whole integers in the smallest unit** (paisa / cents). Never floating point.
- A **double-entry journal** under every transaction; a database constraint rejects any entry where debits ≠ credits.
- Financial operations run inside database transactions (all or nothing).
- Foreign currency: original amount + rate + PKR amount are all stored.
- Settled entries locked; voids and adjustments instead of deletes; full version history.
- Automated invariant tests: trial balance = 0; account balances = sum of their entries; distribution shares = distributable amount; owner statements reconcile.

**Internal ledger mapping** (hidden from the UI; visible in accountant view):

| Transaction | Debit | Credit |
|---|---|---|
| Sale received | Money account | Income (category) |
| Expense paid | Expense (category) | Money account |
| Loan taken | Money account | Loans payable (lender) |
| Loan repaid | Loans payable | Money account |
| Credit given | Credit receivable (person) | Money account |
| Credit returned | Money account | Credit receivable |
| Owner investment | Money account | Owner capital (owner) |
| Owner advance | Owner advances (owner) | Money account |
| Transfer | Destination account | Source account |
| Distribution confirmed | Undistributed profit (net amount) | Reserve · Owner payable (each owner) · Owner advances (deducted) |
| Payout to owner | Owner payable | Money account |
| Reserve release | Reserve | Undistributed profit |

Example check: confirming the worked example debits undistributed profit 25,000 and credits reserve 2,500 + Owner A payable 8,250 + Owner A advances 3,000 + Owner B payable 11,250 = 25,000. ✔

### 6.5 Security model

- Invite-only accounts; email + password or Google sign-in; **2FA (authenticator app) mandatory for owners**; passkeys later.
- **Row-level security on every table:** the database checks company, role and permission for every row, so even an app bug cannot leak finance data to a team member.
- Private file storage; files served only through short-lived signed links.
- API keys (AI, transcription) live only in Edge Functions, never in the browser.
- Full audit log; device / session list with "sign out other devices"; optional auto-lock with a PIN on the installed app.
- Daily automatic database backups (point-in-time recovery on the Pro plan) + a scheduled full export you can keep, for example in Google Drive.
- Security headers (CSP, HSTS), validation on both client and server, rate-limited functions, dependency scanning.
- **Multi-company ready** (every row carries `company_id`), so this system could later be sold as a SaaS product to other agencies.

### 6.6 Data model (main tables)

| Area | Tables |
|---|---|
| Core | `companies`, `profiles` (users), `invitations`, `roles`, `role_permissions`, `owners`, `share_rule_versions`, `share_rule_lines`, `project_share_overrides`, `approvals`, `audit_log` |
| Shared | `attachments`, `comments`, `reactions`, `tags`, `taggings`, `notifications`, `notification_prefs`, `push_subscriptions`, `search_index` |
| Finance | `money_accounts`, `ledger_accounts`, `categories`, `counterparties`, `transactions`, `journal_entries`, `journal_lines`, `loans`, `bills` (incl. recurring), `distributions`, `distribution_items`, `distribution_shares`, `payouts`, `fx_rates` |
| Projects | `clients`, `client_contacts`, `deals`, `products`, `projects`, `project_members`, `milestones` |
| Ideas | `ideas`, `idea_links`, `idea_votes`, `voice_notes`, `voice_listens` |
| Planning | `tasks`, `task_assignees`, `task_checklist_items`, `goals`, `key_results`, `meetings`, `meeting_attendees`, `decisions`, `docs` |

Conventions: UUID keys; `company_id`, `created_by`, `created_at`, `updated_at`, `version` on every table; soft delete (`deleted_at`) where deletion is allowed; full-text search columns on ideas, transcripts, docs, tasks, projects and transactions; `voice_notes` attach to any record (idea, comment, meeting, task).

### 6.7 Project structure

```
pos/
├─ src/
│  ├─ app/            providers, router, layouts (sidebar, tab bar), page transitions
│  ├─ routes/         home, money/*, projects/*, ideas/*, plan/*, settings/*
│  ├─ features/       one folder per module: components, hooks, api, schemas
│  │   finance/ owners/ projects/ ideas/ voice/ planning/ dashboard/ search/ notifications/ settings/
│  ├─ components/ui/  design system (buttons, cards, sheets, charts, keypad…)
│  ├─ lib/            Supabase client, money & date formatting, permissions, offline queue
│  └─ sw/             service worker (caching, background sync, push)
├─ supabase/
│  ├─ migrations/     SQL schema, security policies, ledger functions
│  ├─ functions/      transcribe, ai-summarize, send-push, export, digest
│  ├─ tests/          pgTAP: finance invariants, security policies
│  └─ seed.sql        demo data for testing
├─ tests/e2e/         Playwright flows (phone + desktop)
├─ public/            icons, manifest, splash screens
└─ docs/PLAN.md       this document
```

### 6.8 Quality & delivery

- Strict TypeScript, ESLint, Prettier; database types generated end to end.
- Tests: finance-engine unit tests; pgTAP for security policies and ledger constraints; Playwright end-to-end tests of key flows on iPhone, Android and desktop sizes.
- Performance budget: first load < 2 s on 4G, interactions < 100 ms; Lighthouse PWA checks.
- Environments: local (Supabase CLI), staging, production. Git + GitHub; CI runs tests and applies database migrations.
- Demo data for testing; your real data starts clean (or imported from your sheets).

### 6.9 Running cost (approximate, confirmed at setup)

- Supabase Pro: about $25/month (daily backups, never paused). The free tier works for testing.
- Frontend hosting: free tier (Vercel or Cloudflare).
- Transcription: a fraction of a cent per minute of audio; a few dollars a month at normal use.
- AI summaries (optional): cents per month at your volume.
- Domain: your existing domain, e.g. `os.yourcompany.com`.

---

## 7. Build roadmap

Each phase ends with a working, deployed version you can use and test on phone and laptop.

| Phase | Delivers |
|---|---|
| **0. Foundation** | Repository, design system & chosen style, login (invite, 2FA), company setup wizard, owners & roles, app shell (sidebar, tab bar, transitions), PWA install, settings, audit log |
| **1. Money core** | Accounts, categories, all transaction types, quick add, history & filters, edit / void rules, sharing rules, distribution wizard, payouts, owner statements, reserve, loans & credit, cash position, Dashboard v1 |
| **2. Projects** | Clients, pipeline, projects, payment milestones & pending payments, products, project profitability, finance ↔ project links |
| **3. Ideas & voice** | Idea board, voice recorder (with offline queue), transcription, player, heard receipts, text and voice discussion, conversions |
| **4. Planning** | Tasks (today / list / board), unified calendar, goals linked to finance, meetings & decision log, plans & strategy docs |
| **5. Power & polish** | Push notifications, global search & command palette, reports & PDF / Excel export, approvals, bill reminders, dashboard customization, AI summaries & voice-to-entry drafts, performance & accessibility pass, final security review |

---

## 8. Later options (not in the first version)

- Invoices and quotations (branded PDFs) for clients
- Google Calendar / Gmail integration
- Urdu (RTL) interface
- Team module: salaries, attendance, time tracking per project
- Budgets, forecasts, tax tagging
- "Ask your business" AI chat ("How much did we spend on hosting this year?")
- Client portal
- Selling Company OS itself as a SaaS product

---

## 9. Open questions

1. How many owners are there now, and what are the current ownership and profit-share percentages? Are the two the same?
2. Will employees / developers use this system, or only owners for now?
3. Which money accounts do you use (cash, which banks, JazzCash / Easypaisa, Payoneer / Wise)? Any USD income?
4. Do you usually keep a reserve (e.g. 10%)? Do you distribute per project or monthly?
5. Should distributions or large expenses require the other partner's approval?
6. Voice notes: mostly Urdu, English or mixed? Transcript in Urdu script, Roman Urdu, or English?
7. Do you have a domain, and are you comfortable with Supabase + Vercel / Cloudflare (~$25–40 / month)?
8. App name and logo? (Working name: "Company OS".)
9. Do you have existing data (Excel sheets) to import?
