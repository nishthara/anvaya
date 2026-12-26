import type { PGlite } from '@electric-sql/pglite'
import { createTestDatabase } from './database'
import { KNOWS_WHOSE_CHILD } from './whose-child'

export { ASKS_WHOSE_CHILD } from './whose-child'

export async function databaseThatKnows(): Promise<PGlite> {
  const db = await createTestDatabase()
  await db.exec(KNOWS_WHOSE_CHILD)
  return db
}
