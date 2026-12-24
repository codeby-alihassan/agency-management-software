// Turns one change in the company into the words on the phone, in Roman Urdu.
// The app's own Notifications page uses the same words (src/features/home/Notifications.tsx).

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

/** Pictures in public/notify, drawn by scripts/notify-icons.cjs. */
export type Icon = 'in' | 'out' | 'money' | 'split' | 'task' | 'idea' | 'project' | 'people' | 'doc' | 'reply' | 'voice' | 'goal' | 'meeting' | 'settings' | 'bell'

export interface Payload {
  title: string
  body: string
  link: string
  tag: string
  icon: Icon
}

// word, whether it is feminine (nayi / ki / hui), picture
const things: Record<string, [string, boolean, Icon]> = {
  transactions: ['entry', true, 'money'], distributions: ['profit ki taqseem', true, 'split'], loans: ['qarz', false, 'money'], bills: ['bill', false, 'money'],
  money_accounts: ['account', false, 'money'], share_rules: ['owners ke hisse', false, 'split'], categories: ['category', true, 'settings'],
  clients: ['client', false, 'people'], owners: ['owner', false, 'people'], members: ['teammate', false, 'people'], roles: ['role', false, 'settings'],
  companies: ['company settings', true, 'settings'], products: ['product', false, 'project'], projects: ['project', false, 'project'],
  milestones: ['payment stage', false, 'money'], ideas: ['idea', false, 'idea'], files: ['file', true, 'doc'], docs: ['document', false, 'doc'],
  tasks: ['task', false, 'task'], goals: ['goal', false, 'goal'], meetings: ['meeting', true, 'meeting'], decisions: ['faisla', false, 'doc'],
  comments: ['jawab', false, 'reply'],
}
const emoji: Record<Icon, string> = {
  in: '💰', out: '💸', money: '💵', split: '🤝', task: '📝', idea: '💡', project: '📁', people: '👤', doc: '📄', reply: '💬', voice: '🎤',
  goal: '🎯', meeting: '📅', settings: '⚙️', bell: '🔔',
}
const statuses: Record<string, string> = {
  todo: 'karna baqi', doing: 'kaam jaari', done: 'mukammal', open: 'khula', closed: 'band', pending: 'manzoori baqi', confirmed: 'manzoor', void: 'cancel',
  active: 'chal raha', on_hold: 'ruka hua', achieved: 'haasil', missed: 'reh gaya', archived: 'archive', rejected: 'radd', parked: 'baad ke liye',
}
const symbols: Record<string, string> = { PKR: 'Rs', INR: '₹', USD: '$', EUR: '€', GBP: '£', CAD: 'C$', AUD: 'A$', BDT: '৳' }

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function amountText(minor: number, currency: string, format?: string | null) {
  const n = new Intl.NumberFormat(format === 'lakh' ? 'en-IN' : 'en-US', { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 })
  return `${symbols[currency] ?? currency} ${n.format(minor / 100)}`
}

/** What happened as a headline, and who did it as a sentence. */
export function describe(i: Omit<Item, 'link' | 'tag'>, own = false): { head: string; by: string; icon: Icon } {
  const who = own ? 'Aap' : i.actor_name || 'Kisi'
  let [word, fem, icon] = things[i.entity_type] ?? ['cheez', true, 'bell' as Icon]
  const voice = i.voice || (i.entity_type === 'files' && i.kind === 'voice')
  if (voice) [word, fem, icon] = ['voice note', false, 'voice']
  if (i.entity_type === 'transactions' && i.kind === 'income') icon = 'in'
  if (i.entity_type === 'transactions' && i.kind === 'expense') [word, fem, icon] = ['kharcha', false, 'out']
  const v = (m: string, f: string) => (fem ? f : m)

  if (i.entity_type === 'tasks' && i.action === 'update' && i.from_status && i.status === 'done') {
    return { head: '✅ Task mukammal', by: `${who} ne mukammal kiya`, icon }
  }
  const w = cap(word)
  const at = `${emoji[icon]} `
  switch (i.action) {
    case 'create':
      if (icon === 'in') return { head: `${at}Paise aaye`, by: `${who} ne entry ki`, icon }
      return { head: `${at}${v('Naya', 'Nayi')} ${word}`, by: `${who} ne ${i.entity_type === 'comments' ? 'jawab diya' : v('add kiya', 'add ki')}`, icon }
    case 'delete':
      return { head: `🗑️ ${w} delete`, by: `${who} ne ${v('delete kiya', 'delete ki')}`, icon }
    case 'restore':
      return { head: `↩️ ${w} wapas`, by: `${who} ne ${v('wapas rakha', 'wapas rakhi')}`, icon }
    case 'void':
      return { head: `🚫 ${w} cancel`, by: `${who} ne ${v('cancel kiya', 'cancel ki')}`, icon }
    default:
      return { head: `${at}${w} mein tabdeeli`, by: `${who} ne tabdeeli ki`, icon }
  }
}

export const statusText = (s: string) => statuses[s] ?? s.replace(/_/g, ' ')

export function compose(i: Item, more: number, currency: string, format?: string | null, own = false): Payload {
  const { head, by, icon } = describe(i, own)
  const moved = i.from_status && i.status && !(i.entity_type === 'tasks' && i.status === 'done')
  const lines = [
    i.title,
    i.text,
    moved ? `Ab: ${statusText(i.status!)}` : null,
    by,
    more > 0 ? `+${more} aur ${more === 1 ? 'tabdeeli' : 'tabdeeliyan'}` : null,
  ]
  return {
    title: clip(i.amount == null ? head : `${head}: ${amountText(i.amount, currency, format)}`, 120),
    body: clip(lines.filter(Boolean).join('\n'), 400),
    link: i.link,
    tag: i.tag,
    icon,
  }
}

/** Messages meant for one person are stored in English (app.notify); these are their Roman Urdu words. */
export function personal(n: { title: string; body?: string | null }): { title: string; body: string; icon: Icon } {
  const body = n.body ?? ''
  let m: RegExpMatchArray | null
  if ((m = n.title.match(/^(.+) gave you a task$/))) return { title: '📝 Aap ke liye naya task', body: `${body}\n${m[1]} ne diya`, icon: 'task' }
  if ((m = n.title.match(/^(.+) replied with a voice note$/))) return { title: '🎤 Naya voice note', body: `${body}\n${m[1]} ne bheja`, icon: 'voice' }
  if ((m = n.title.match(/^(.+) commented$/))) return { title: '💬 Naya jawab', body: `${body}\n${m[1]} ne jawab diya`, icon: 'reply' }
  if ((m = n.title.match(/^New meeting: (.+)$/s))) return { title: '📅 Nayi meeting', body: `${m[1]}\n${body}`, icon: 'meeting' }
  if (n.title === 'Profit distribution needs your approval') return { title: '🤝 Aap ki manzoori chahiye', body: 'Profit ki taqseem aap ka intezar kar rahi hai', icon: 'split' }
  return { title: n.title, body, icon: 'bell' }
}
