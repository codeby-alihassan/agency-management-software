import { beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { asUser, freshDb, rpc } from './db'

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const T = '00000000-0000-4000-8000-00000000000c'
const rs = (n: number) => n * 100 // rupees → paisa

let db: PGlite
let s: any
let ownerA: string
let ownerB: string
let bank: string
let cash: string
let project: string
let incomeId: string

async function fails(p: Promise<unknown>, msg: RegExp) {
  await expect(p).rejects.toThrow(msg)
}

beforeAll(async () => {
  db = await freshDb()
  await asUser(db, A, 'ali@example.com')
  s = await rpc(db, 'setup_company', {
    company: { name: 'Example Labs', base_currency: 'PKR', default_reserve_pct: 10 },
    me: { full_name: 'Ali' },
    owners: [
      { name: 'Ali', is_me: true, ownership_pct: 50, profit_pct: 50 },
      { name: 'Bilal', email: 'bilal@example.com', ownership_pct: 50, profit_pct: 50 },
    ],
    accounts: [
      { name: 'Cash', type: 'cash', opening_balance: rs(10000) },
      { name: 'Meezan Bank', type: 'bank', opening_balance: 0 },
    ],
  })
  ownerA = s.owners.find((o: any) => o.name === 'Ali').id
  ownerB = s.owners.find((o: any) => o.name === 'Bilal').id
  cash = s.accounts.find((a: any) => a.name === 'Cash').id
  bank = s.accounts.find((a: any) => a.name === 'Meezan Bank').id
})

describe('setup', () => {
  it('creates company, admin member, owners, shares and opening balance', async () => {
    expect(s.company.name).toBe('Example Labs')
    expect(s.permissions).toContain('*')
    expect(s.owners).toHaveLength(2)
    expect(Number(s.owners[0].profit_pct)).toBe(50)
    const ov = await rpc(db, 'money_overview')
    expect(ov.position.cash).toBe(rs(10000))
    expect(ov.position.opening).toBe(rs(10000))
  })

  it('refuses a second setup', async () => {
    await fails(rpc(db, 'setup_company', { company: { name: 'X' }, me: { full_name: 'X' }, owners: [] }), /already/)
  })
})

describe('the worked example: 30,000 sale, 5,000 expense, 10% reserve, 50/50', () => {
  it('records the sale and expense against a project', async () => {
    const client = await rpc(db, 'save_client', { name: 'Ahmed Traders' })
    const pr = await rpc(db, 'save_project', {
      name: 'POS system',
      client_id: client.id,
      contract_value: rs(50000),
      milestones: [
        { title: 'Advance', amount: rs(30000), due_date: '2026-12-01' },
        { title: 'Delivery', amount: rs(20000), due_date: '2027-01-15' },
      ],
    })
    project = pr.id
    const full = await rpc(db, 'get_project', { id: project })
    const inc = await rpc(db, 'save_transaction', {
      kind: 'income', amount: rs(30000), account_id: bank, project_id: project,
      milestone_id: full.milestones[0].id, txn_date: '2026-12-10', title: 'POS advance',
    })
    incomeId = inc.id
    expect(inc.client_name).toBe('Ahmed Traders')
    expect(inc.category_name).toBe('Other income')
    await rpc(db, 'save_transaction', {
      kind: 'expense', amount: rs(5000), account_id: bank, project_id: project, txn_date: '2026-12-11', title: 'Hosting',
    })
    const p2 = await rpc(db, 'get_project', { id: project })
    expect(p2.received).toBe(rs(30000))
    expect(p2.expenses).toBe(rs(5000))
    expect(p2.milestones[0].received).toBe(rs(30000))
    expect(p2.undistributed).toBe(rs(25000))
  })

  it('takes an owner advance', async () => {
    await rpc(db, 'save_transaction', { kind: 'owner_advance', amount: rs(3000), account_id: cash, owner_id: ownerA })
    const ov = await rpc(db, 'money_overview')
    expect(ov.owners.find((o: any) => o.id === ownerA).advance).toBe(rs(3000))
  })

  it('previews the distribution with the right numbers', async () => {
    const pv = await rpc(db, 'distribution_preview', { scope: 'project', project_id: project })
    const net = pv.items.reduce((a: number, i: any) => a + i.signed, 0)
    expect(net).toBe(rs(25000))
    expect(pv.owners).toHaveLength(2)
    expect(pv.owners.find((o: any) => o.owner_id === ownerA).advance).toBe(rs(3000))
    expect(Number(pv.default_reserve_pct)).toBe(10)
  })

  it('rejects shares that do not add up', async () => {
    const pv = await rpc(db, 'distribution_preview', { scope: 'project', project_id: project })
    await fails(rpc(db, 'create_distribution', {
      scope: 'project', project_id: project, item_ids: pv.items.map((i: any) => i.id), reserve_amount: rs(2500),
      shares: [{ owner_id: ownerA, pct: 50, share: rs(11250) }, { owner_id: ownerB, pct: 50, share: rs(11000) }],
    }), /must equal/)
  })

  it('confirms the distribution and posts a balanced journal', async () => {
    const pv = await rpc(db, 'distribution_preview', { scope: 'project', project_id: project })
    const d = await rpc(db, 'create_distribution', {
      scope: 'project', project_id: project, item_ids: pv.items.map((i: any) => i.id), reserve_amount: rs(2500),
      shares: [
        { owner_id: ownerA, pct: 50, share: rs(11250), advance_deducted: rs(3000) },
        { owner_id: ownerB, pct: 50, share: rs(11250), advance_deducted: 0 },
      ],
    })
    expect(d.status).toBe('confirmed')
    expect(d.net).toBe(rs(25000))
    expect(d.distributable).toBe(rs(22500))
    expect(d.shares.find((x: any) => x.owner_id === ownerA).payable).toBe(rs(8250))
    expect(d.shares.find((x: any) => x.owner_id === ownerB).payable).toBe(rs(11250))

    const ov = await rpc(db, 'money_overview')
    const p = ov.position
    expect(p.cash).toBe(rs(10000 + 30000 - 5000 - 3000))
    expect(p.reserve).toBe(rs(2500))
    expect(p.owed_to_owners).toBe(rs(8250 + 11250))
    expect(p.undistributed).toBe(0)
    expect(p.advances).toBe(0)
    expect(p.cash + p.credit_given + p.advances).toBe(
      p.reserve + p.owed_to_owners + p.undistributed + p.borrowed + p.capital + p.opening)
    expect(ov.pool.net).toBe(0)
    const rep = await rpc(db, 'report')
    expect(rep.trial_total).toBe(0)
  })

  it('locks entries that were distributed', async () => {
    await fails(rpc(db, 'save_transaction', { id: incomeId, amount: rs(31000) }), /locked/)
    await fails(rpc(db, 'void_transaction', { id: incomeId, reason: 'test' }), /distribution/)
  })

  it('pays owners but never more than they are owed', async () => {
    await fails(rpc(db, 'save_transaction', { kind: 'payout', amount: rs(9000), account_id: bank, owner_id: ownerA }), /only owed/)
    const d = (await rpc(db, 'list_distributions'))[0]
    await rpc(db, 'save_transaction', { kind: 'payout', amount: rs(8250), account_id: bank, owner_id: ownerA, distribution_ref: d.id })
    const st = await rpc(db, 'owner_statement', { owner_id: ownerA })
    expect(st.payable).toBe(0)
    expect(st.earned_all).toBe(rs(11250))
    expect(st.paid_all).toBe(rs(8250))
    expect(st.lines.some((l: any) => l.type === 'advance_settled')).toBe(true)
    const d2 = await rpc(db, 'get_distribution', { id: d.id })
    expect(d2.shares.find((x: any) => x.owner_id === ownerA).paid).toBe(rs(8250))
  })

  it('needs payouts voided before voiding a distribution, then unlocks entries', async () => {
    const d = (await rpc(db, 'list_distributions'))[0]
    await fails(rpc(db, 'void_distribution', { id: d.id, reason: 'mistake' }), /payouts/)
    const payouts = await rpc(db, 'list_transactions', { kinds: ['payout'] })
    await rpc(db, 'void_transaction', { id: payouts.items[0].id, reason: 'redo' })
    await rpc(db, 'void_distribution', { id: d.id, reason: 'mistake' })
    const ov = await rpc(db, 'money_overview')
    expect(ov.pool.net).toBe(rs(25000))
    expect(ov.position.owed_to_owners).toBe(0)
    expect(ov.position.reserve).toBe(0)
    expect(ov.position.advances).toBe(rs(3000))
    const rep = await rpc(db, 'report')
    expect(rep.trial_total).toBe(0)
    // the entry is editable again
    const edited = await rpc(db, 'save_transaction', { id: incomeId, title: 'POS advance payment' })
    expect(edited.title).toBe('POS advance payment')
    expect(edited.version).toBeGreaterThan(1)
  })
})

describe('loans, credit, transfers, reserve, foreign currency', () => {
  it('tracks borrowed money and repayments', async () => {
    const loan = await rpc(db, 'save_loan', { direction: 'borrowed', party_name: 'Uncle Hamid', due_date: '2027-03-01' })
    await rpc(db, 'save_transaction', { kind: 'loan_in', amount: rs(50000), account_id: bank, loan_id: loan.id })
    await rpc(db, 'save_transaction', { kind: 'loan_repay', amount: rs(10000), account_id: bank, loan_id: loan.id })
    await fails(rpc(db, 'save_transaction', { kind: 'loan_repay', amount: rs(50000), account_id: bank, loan_id: loan.id }), /more than/)
    const l = await rpc(db, 'get_loan', { id: loan.id })
    expect(l.principal).toBe(rs(50000))
    expect(l.outstanding).toBe(rs(40000))
    const ov = await rpc(db, 'money_overview')
    expect(ov.position.borrowed).toBe(rs(40000))
  })

  it('tracks credit given out', async () => {
    const cr = await rpc(db, 'save_loan', { direction: 'lent', party_name: 'Friend' })
    await rpc(db, 'save_transaction', { kind: 'credit_out', amount: rs(2000), account_id: cash, loan_id: cr.id })
    await fails(rpc(db, 'save_transaction', { kind: 'loan_in', amount: rs(1), account_id: cash, loan_id: cr.id }), /lent/)
    const ov = await rpc(db, 'money_overview')
    expect(ov.position.credit_given).toBe(rs(2000))
  })

  it('transfers between accounts without changing profit', async () => {
    const before = await rpc(db, 'money_overview')
    await rpc(db, 'save_transaction', { kind: 'transfer', amount: rs(1000), account_id: bank, to_account_id: cash })
    await fails(rpc(db, 'save_transaction', { kind: 'transfer', amount: rs(1000), account_id: bank, to_account_id: bank }), /different/)
    const after = await rpc(db, 'money_overview')
    expect(after.position.cash).toBe(before.position.cash)
    expect(after.position.undistributed).toBe(before.position.undistributed)
  })

  it('converts foreign currency to PKR', async () => {
    await fails(rpc(db, 'save_transaction', { kind: 'income', amount: 10000, currency: 'USD', account_id: bank }), /exchange rate/)
    const t = await rpc(db, 'save_transaction', { kind: 'income', amount: 10000, currency: 'USD', fx_rate: 280.5, account_id: bank })
    expect(t.base_amount).toBe(2805000)
  })

  it('moves money into and out of the reserve', async () => {
    await rpc(db, 'save_transaction', { kind: 'reserve_add', amount: rs(1000) })
    await fails(rpc(db, 'save_transaction', { kind: 'reserve_release', amount: rs(5000) }), /reserve only has/)
    const ov = await rpc(db, 'money_overview')
    expect(ov.position.reserve).toBe(rs(1000))
    const rep = await rpc(db, 'report')
    expect(rep.trial_total).toBe(0)
  })

  it('records a repeating bill and moves its due date', async () => {
    const b = await rpc(db, 'save_bill', { title: 'VPS', amount: rs(4000), account_id: bank, due_date: '2026-12-20', repeat: 'monthly' })
    const r = await rpc(db, 'record_bill', { id: b.id })
    expect(r.transaction.kind).toBe('expense')
    expect(r.bill.due_date).toBe('2027-01-20')
  })

  it('keeps the books balanced after everything', async () => {
    const ov = await rpc(db, 'money_overview')
    const p = ov.position
    expect(p.cash + p.credit_given + p.advances).toBe(
      p.reserve + p.owed_to_owners + p.undistributed + p.borrowed + p.capital + p.opening)
    const rep = await rpc(db, 'report')
    expect(rep.trial_total).toBe(0)
  })
})

describe('people and permissions', () => {
  it('lets an invited partner join and see money', async () => {
    await asUser(db, B, 'bilal@example.com')
    const sb = await rpc(db, 'session')
    expect(sb.member.full_name).toBe('Bilal')
    expect(sb.permissions).toContain('finance.*')
    const ov = await rpc(db, 'money_overview')
    expect(ov.position.cash).toBeGreaterThan(0)
  })

  it('hides money from a team member, at the database level', async () => {
    await asUser(db, A, 'ali@example.com')
    const team = s.roles.find((r: any) => r.name === 'Team member')
    await rpc(db, 'save_member', { email: 'dev@example.com', full_name: 'Dev', role_id: team.id })
    await asUser(db, T, 'dev@example.com')
    const st = await rpc(db, 'session')
    expect(st.member.full_name).toBe('Dev')
    await fails(rpc(db, 'list_transactions'), /permission/)
    await fails(rpc(db, 'money_overview'), /permission/)
    const pr = await rpc(db, 'get_project', { id: project })
    expect(pr.contract_value).toBeUndefined()
    expect(pr.received).toBeNull()
    const d = await rpc(db, 'dashboard')
    expect(d.money).toBeUndefined()
    const act = await rpc(db, 'activity', { limit: 50 })
    expect(act.every((a: any) => a.entity_type !== 'transactions')).toBe(true)
  })

  it('requires shares to add up to 100%', async () => {
    await asUser(db, A, 'ali@example.com')
    await fails(rpc(db, 'set_share_rule', {
      effective_from: '2027-01-01',
      lines: [{ owner_id: ownerA, ownership_pct: 60, profit_pct: 60 }, { owner_id: ownerB, ownership_pct: 30, profit_pct: 40 }],
    }), /100%/)
    const rules = await rpc(db, 'set_share_rule', {
      effective_from: '2026-12-01',
      lines: [{ owner_id: ownerA, ownership_pct: 50, profit_pct: 60 }, { owner_id: ownerB, ownership_pct: 50, profit_pct: 40 }],
    })
    expect(rules).toHaveLength(2)
    const pv = await rpc(db, 'distribution_preview')
    expect(Number(pv.owners.find((o: any) => o.owner_id === ownerA).pct)).toBe(60)
  })

  it('asks every owner to approve when approvals are on', async () => {
    await rpc(db, 'update_company', { require_distribution_approval: true })
    const pv = await rpc(db, 'distribution_preview')
    const net = pv.items.reduce((a: number, i: any) => a + i.signed, 0)
    const d = await rpc(db, 'create_distribution', {
      scope: 'all', item_ids: pv.items.map((i: any) => i.id), reserve_amount: 0,
      shares: [{ owner_id: ownerA, pct: 60, share: net - Math.floor(net / 2) }, { owner_id: ownerB, pct: 40, share: Math.floor(net / 2) }],
    })
    expect(d.status).toBe('pending')
    const mid = await rpc(db, 'money_overview')
    expect(mid.position.owed_to_owners).toBe(0)
    await asUser(db, B, 'bilal@example.com')
    const n = await rpc(db, 'notifications')
    expect(n.unread).toBeGreaterThan(0)
    const d2 = await rpc(db, 'approve_distribution', { id: d.id })
    expect(d2.status).toBe('confirmed')
    const ov = await rpc(db, 'money_overview')
    expect(ov.position.owed_to_owners).toBe(net)
    expect((await rpc(db, 'report')).trial_total).toBe(0)
  })
})

describe('ideas, voice and planning', () => {
  it('shares a voice idea and tracks who heard it', async () => {
    await asUser(db, A, 'ali@example.com')
    const i = await rpc(db, 'save_idea', { title: 'POS for pharmacies', type: 'saas', summary: 'Expiry tracking' })
    const sess = await rpc(db, 'session')
    const f = await rpc(db, 'add_file', {
      entity_type: 'ideas', entity_id: i.id, kind: 'voice', path: `${sess.company.id}/ideas/${i.id}/a.webm`,
      mime: 'audio/webm', duration_ms: 134000, transcript: 'Pharmacies need batch-wise stock', transcript_status: 'done',
    })
    expect(f.heard_by_me).toBe(true)
    await asUser(db, B, 'bilal@example.com')
    let idea = await rpc(db, 'get_idea', { id: i.id })
    expect(idea.unheard).toBe(1)
    const dash = await rpc(db, 'dashboard')
    expect(dash.attention.some((x: any) => x.kind === 'unheard')).toBe(true)
    await rpc(db, 'listen_file', { id: f.id })
    idea = await rpc(db, 'get_idea', { id: i.id })
    expect(idea.unheard).toBe(0)
    expect(idea.files[0].listened_by[0].name).toBe('Bilal')
    await rpc(db, 'add_comment', { entity_type: 'ideas', entity_id: i.id, body: 'Love it' })
    await rpc(db, 'vote_idea', { id: i.id, value: 1 })
    const found = await rpc(db, 'search', { q: 'batch-wise' })
    expect(found.some((r: any) => r.type === 'idea')).toBe(true)
    const conv = await rpc(db, 'convert_idea', { id: i.id, to: 'project' })
    expect(conv.link).toContain('/projects/')
  })

  it('creates tasks, repeats them, and tracks revenue goals from real data', async () => {
    const t = await rpc(db, 'save_task', { title: 'Weekly invoice check', repeat: 'weekly', due_date: '2026-12-22' })
    await rpc(db, 'save_task', { id: t.id, status: 'done' })
    const open = await rpc(db, 'list_tasks', { view: 'open' })
    expect(open.some((x: any) => x.title === 'Weekly invoice check' && x.due_date === '2026-12-29')).toBe(true)
    const g = await rpc(db, 'save_goal', { title: 'Q4 revenue', metric: 'revenue', target: rs(100000), start_date: '2026-10-01', end_date: '2026-12-31' })
    expect(g.current).toBeGreaterThanOrEqual(rs(30000))
    const cal = await rpc(db, 'calendar', { from: '2026-12-01', to: '2027-01-31' })
    expect(cal.some((e: any) => e.type === 'milestone')).toBe(true)
  })

  it('soft-deletes and restores', async () => {
    const t = await rpc(db, 'save_task', { title: 'Temp' })
    await rpc(db, 'delete_record', { type: 'tasks', id: t.id })
    const trash = await rpc(db, 'list_trash')
    expect(trash.some((x: any) => x.id === t.id)).toBe(true)
    await rpc(db, 'restore_record', { type: 'tasks', id: t.id })
    await fails(rpc(db, 'delete_record', { type: 'projects', id: project }), /money entries/)
  })

  it('exports everything', async () => {
    const ex = await rpc(db, 'export_all')
    expect(ex.transactions.length).toBeGreaterThan(5)
    expect(ex.format).toBe('company-os/1')
  })

  it('rejects stale edits (optimistic locking)', async () => {
    const t = await rpc(db, 'save_task', { title: 'Lock test' })
    await rpc(db, 'save_task', { id: t.id, title: 'Changed', version: t.version })
    await fails(rpc(db, 'save_task', { id: t.id, title: 'Stale', version: t.version }), /changed this/)
  })

  it('shows each new record once in the activity feed', async () => {
    const idea = await rpc(db, 'save_idea', { title: 'Feed test idea' })
    const pr = await rpc(db, 'save_project', { name: 'Feed test project', milestones: [{ title: 'Advance', amount: rs(1000) }] })
    const feed = await rpc(db, 'activity', { limit: 50 })
    const forIdea = feed.filter((a: any) => a.entity_id === idea.id)
    expect(forIdea).toHaveLength(1)
    expect(forIdea[0].action).toBe('create')
    const forProject = feed.filter((a: any) => a.entity_id === pr.id)
    expect(forProject).toHaveLength(1)
    expect(feed.some((a: any) => a.entity_type === 'milestones' && a.at === forProject[0].at)).toBe(false)
  })

  it("uses the company's time zone for today", async () => {
    // Postgres runs in UTC; between midnight and 5 AM in Pakistan its date is still yesterday
    await db.query("set timezone to 'UTC'")
    await rpc(db, 'list_tasks', { view: 'today' })
    const r = await db.query<{ tz: string }>("select current_setting('timezone') as tz")
    expect(r.rows[0].tz).toBe('Asia/Karachi')
  })
})
