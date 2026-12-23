import { useSyncExternalStore } from 'react'
import type { Meeting, Project, Task, Txn, TxnKind, Idea, Loan, Bill, Goal, Client } from '@/lib/types'

export type QuickOpen =
  | { type: 'menu' }
  | { type: 'txn'; kind?: TxnKind; preset?: Partial<Txn>; edit?: Txn }
  | { type: 'idea'; voice?: boolean; edit?: Idea }
  | { type: 'task'; preset?: Partial<Task>; edit?: Task }
  | { type: 'project'; edit?: Project; preset?: Partial<Project> }
  | { type: 'meeting'; edit?: Meeting; preset?: Partial<Meeting> }
  | { type: 'loan'; edit?: Loan; direction?: 'borrowed' | 'lent' }
  | { type: 'bill'; edit?: Bill }
  | { type: 'goal'; edit?: Goal }
  | { type: 'client'; edit?: Client }
  | { type: 'search' }

let state: QuickOpen | null = null
const subs = new Set<() => void>()

export const quick = {
  open(o: QuickOpen) {
    state = o
    subs.forEach((s) => s())
  },
  close() {
    state = null
    subs.forEach((s) => s())
  },
  get: () => state,
  subscribe(cb: () => void) {
    subs.add(cb)
    return () => subs.delete(cb)
  },
}

export function useQuick() {
  return useSyncExternalStore(quick.subscribe, quick.get, quick.get)
}
