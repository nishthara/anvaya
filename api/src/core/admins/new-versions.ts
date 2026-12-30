import type { SafetyCategory } from '@anvaya/shared'
import type { DatabasePort } from '../../integrations/ports'
import { ABOUT } from './case'

/**
 * An admin only answers what they have read. So a case gets a new version whenever something else is said of it, also
 * while it is closed and nobody has to be told.
 */
export async function newVersions<T>(tx: DatabasePort, thingId: string, change: () => Promise<T>): Promise<T> {
  const before = await tx.query<{ id: string; version: number; about: SafetyCategory | null }>(
    `select id, version, ${ABOUT} as about from admin_case where thing_id = $1`,
    [thingId],
  )
  const done = await change()
  for (const { id, version, about } of before) {
    await tx.query(
      `update admin_case set version = version + 1 where id = $1 and version = $2 and ${ABOUT} is distinct from $3`,
      [id, version, about],
    )
  }
  return done
}
