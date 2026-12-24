// Turns one change in the company into the words on the phone.

export interface Item {
  entity_type: string
  action: string
  actor_name?: string | null
  kind?: string | null
  status?: string | null
  from_status?: string | null
  title?: string | null
  text?: string | null
  voice?: boolean
  amount?: number | null
  link: string
  tag: string
}

export interface Payload {
  title: string
  body: string
  link: string
  tag: string
}

const nouns: Record<string, string> = {
  transactions: 'a money entry', distributions: 'a profit split', loans: 'a loan', bills: 'a bill', clients: 'a client',
  products: 'a product', projects: 'a project', milestones: 'a payment stage', ideas: 'an idea', files: 'a file', tasks: 'a task',
  goals: 'a goal', meetings: 'a meeting', decisions: 'a decision', docs: 'a doc', owners: 'an owner', members: 'a teammate',
  money_accounts: 'a money account', share_rules: 'the owners’ shares', categories: 'a category', roles: 'a role', companies: 'the company settings',
}
const verbs: Record<string, string> = { create: 'added', update: 'changed', delete: 'deleted', restore: 'restored', void: 'voided' }
const symbols: Record<string, string> = { PKR: 'Rs', INR: '₹', USD: '$', EUR: '€', GBP: '£', CAD: 'C$', AUD: 'A$', BDT: '৳' }

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

export function amountText(minor: number, currency: string, format?: string | null) {
  const n = new Intl.NumberFormat(format === 'lakh' ? 'en-IN' : 'en-US', { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 })
  return `${symbols[currency] ?? currency} ${n.format(minor / 100)}`
}

export function compose(i: Item, more: number, currency: string, format?: string | null, own = false): Payload {
  const who = own ? 'You' : i.actor_name || 'Someone'
  let what = `${verbs[i.action] ?? 'changed'} ${nouns[i.entity_type] ?? 'something'}`
  if (i.entity_type === 'transactions' && (i.kind === 'income' || i.kind === 'expense')) {
    what = `${verbs[i.action] ?? 'changed'} ${i.kind === 'income' ? 'money in' : 'an expense'}`
  } else if (i.entity_type === 'comments') {
    what = i.action === 'create' ? (i.voice ? 'replied with a voice note' : 'replied') : `${verbs[i.action] ?? 'changed'} a reply`
  } else if (i.entity_type === 'files' && i.kind === 'voice') {
    what = `${i.action === 'create' ? 'recorded' : (verbs[i.action] ?? 'changed')} a voice note`
  } else if (i.entity_type === 'tasks' && i.from_status && i.status === 'done') {
    what = 'finished a task'
  }
  const bits = [i.title, i.amount == null ? null : amountText(i.amount, currency, format)]
  if (i.from_status && i.status && !(i.entity_type === 'tasks' && i.status === 'done')) bits.push(`now ${i.status.replace(/_/g, ' ')}`)
  const lines = [bits.filter(Boolean).join(' · '), i.text, more > 0 ? `and ${more} more ${more === 1 ? 'change' : 'changes'}` : null]
  return {
    title: clip(`${who} ${what}`, 120),
    body: clip(lines.filter(Boolean).join('\n'), 400),
    link: i.link,
    tag: i.tag,
  }
}
