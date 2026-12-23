import { IdbFs, PGlite } from '@electric-sql/pglite'
import { worker } from '@electric-sql/pglite/worker'

// The database lives in IndexedDB. Queries don't wait for the disk (relaxedDurability), which keeps
// reading fast. Writes are made durable explicitly: after every change the app sends a flush request on
// this channel and only reports "saved" once the leader tab's worker has written everything to disk.
let fs: IdbFs | null = null
const flushes = new BroadcastChannel('cos-db-flush')
flushes.onmessage = async (e: MessageEvent<{ id?: string }>) => {
  if (!fs || !e.data?.id) return
  try {
    await fs.syncToFs(false)
  } finally {
    flushes.postMessage({ done: e.data.id })
  }
}

worker({
  async init() {
    fs = new IdbFs('company-os')
    return PGlite.create({ fs, relaxedDurability: true })
  },
})
