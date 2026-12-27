import { noTransaction } from './access/sight'
import type { DatabasePort } from './integrations/ports'

/** How Postgres says that somebody else held for too long what this needed. Nothing of the try is kept then. */
const WAITED_TOO_LONG = '55P03'
/** Each waits for five seconds, and what a stopped program holds is let go after thirty. */
const MOST_TRIES = 8

/**
 * Tries again whatever waited too long for somebody else. For work that nobody waits for, above all where something was
 * paid for: giving up on keeping it would mean paying twice. What is done in a transaction may only ask the database.
 */
export function patient(db: DatabasePort): DatabasePort {
  return noTransaction({
    query: (sql, params) => again(() => db.query(sql, params)),
    transaction: (work) => again(() => db.transaction(work)),
  })
}

async function again<T>(ask: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries += 1) {
    try {
      return await ask()
    } catch (error) {
      if (tries === MOST_TRIES || !(error instanceof Error && 'code' in error && error.code === WAITED_TOO_LONG)) {
        throw error
      }
    }
  }
}
