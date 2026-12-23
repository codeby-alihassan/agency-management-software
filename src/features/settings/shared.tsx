export const swatches = ['#3B5BDB', '#0CA678', '#F08C00', '#E03131', '#7048E8', '#1098AD', '#D6336C', '#495057']

/** What each permission means, grouped the way people think about them. */
export const permissionGroups: { label: string; perms: { key: string; label: string }[] }[] = [
  { label: 'Money', perms: [
    { key: 'finance.view', label: 'See money: cash, sales, expenses, profit' },
    { key: 'finance.edit', label: 'Add and edit money entries, loans and bills' },
    { key: 'finance.distribute', label: 'Split profit and pay owners' },
  ] },
  { label: 'Projects', perms: [
    { key: 'projects.view', label: 'See projects, clients and products' },
    { key: 'projects.edit', label: 'Add and change projects, clients and products' },
  ] },
  { label: 'Ideas', perms: [
    { key: 'ideas.view', label: 'See and listen to ideas' },
    { key: 'ideas.edit', label: 'Add ideas, record voice notes, vote' },
  ] },
  { label: 'Plan', perms: [
    { key: 'plan.view', label: 'See tasks, meetings, goals and plans' },
    { key: 'plan.edit', label: 'Add and change tasks, meetings, goals and plans' },
  ] },
  { label: 'Admin', perms: [
    { key: 'settings.manage', label: 'Company settings, money accounts and categories' },
    { key: 'people.manage', label: 'People, roles and owners' },
    { key: 'audit.view', label: 'See the full history of changes' },
  ] },
]

export function hasPerm(perms: string[], p: string) {
  return perms.includes('*') || perms.includes(p) || perms.includes(`${p.split('.')[0]}.*`)
}

/** Turns wildcards into the full list, so a role can be edited one permission at a time. */
export function expandPerms(perms: string[]) {
  return permissionGroups.flatMap((g) => g.perms.map((p) => p.key)).filter((k) => hasPerm(perms, k))
}
