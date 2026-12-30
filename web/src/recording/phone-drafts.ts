import type { Draft, DraftStore } from './outbox'

const DATABASE = 'anvaya'
const TABLE = 'drafts'

/** Keeps recordings, and what was typed, in the browser's own database, which survives a closed page or a restart. */
export function createPhoneDrafts<Kept = Draft>(): DraftStore<Kept> {
  return {
    save: async (key, draft) => {
      await inTable('readwrite', (table) => table.put(draft, key))
    },
    load: async (key) => ((await inTable('readonly', (table) => table.get(key))) as Kept | undefined) ?? null,
    remove: async (key) => {
      await inTable('readwrite', (table) => table.delete(key))
    },
  }
}

/** Forgets everything whose name begins with one of these. */
export async function forgetOnPhone(beginnings: string[]): Promise<void> {
  // A browser that keeps nothing has nothing to forget.
  if (!('indexedDB' in globalThis)) return
  for (const one of beginnings) await inTable('readwrite', (table) => table.delete(allFrom(one))).catch(() => null)
}

export async function isOnPhone(beginnings: string[]): Promise<boolean> {
  if (!('indexedDB' in globalThis)) return false
  const counts = beginnings.map((one) => inTable('readonly', (table) => table.count(allFrom(one))).catch(() => 0))
  return (await Promise.all(counts)).some((count) => count !== 0)
}

const allFrom = (beginning: string) => IDBKeyRange.bound(beginning, `${beginning}\uffff`)

/** Resolves only once the browser says the change is safely stored. */
async function inTable(mode: IDBTransactionMode, work: (table: IDBObjectStore) => IDBRequest): Promise<unknown> {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(TABLE, mode)
      const request = work(transaction.objectStore(TABLE))
      transaction.oncomplete = () => {
        resolve(request.result)
      }
      transaction.onabort = () => {
        reject(transaction.error ?? new Error('The browser refused to store the recording'))
      }
    })
  } finally {
    db.close()
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(TABLE)
    }
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(request.error ?? new Error('The browser has no storage'))
    }
  })
}
