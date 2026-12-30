import type { PersonId, SafetyThing } from '@anvaya/shared'
import type { Reach } from '../../access/safe'
import { maySeeMemory } from '../../access/seeing-memories'
import { maySeePost } from '../../access/seeing-posts'
import type { DatabasePort } from '../../integrations/ports'

/** Only these two can change once others have them. */
const reaching = (reach: Reach) => ({
  post: maySeePost('$2', undefined, reach),
  memory: maySeeMemory('$2', undefined, reach),
})
const HAD = reaching('before')
const BUT_FOR_REPORT = { now: reaching('but_for_report'), before: reaching('before_but_for_report') }

/**
 * They had it until its author changed it a moment ago, so they can still report it. What is reported is what it says
 * now, because nothing older is kept.
 */
export async function hadIt(db: DatabasePort, personId: PersonId, { kind, id }: SafetyThing): Promise<boolean> {
  if (kind !== 'post' && kind !== 'memory') return false
  return (await db.query(`select 1 from ${kind} where ${kind}.id = $1 and ${HAD[kind]}`, [id, personId])).length > 0
}

/** They reported it, and would see it otherwise. So it may say something else by now that they can report as well. */
export async function hasButForReport(db: DatabasePort, by: PersonId, { kind, id }: SafetyThing): Promise<boolean> {
  if (kind !== 'post' && kind !== 'memory') return false
  const { now, before } = BUT_FOR_REPORT
  const found = await db.query(`select 1 from ${kind} where ${kind}.id = $1 and (${now[kind]} or ${before[kind]})`, [
    id,
    by,
  ])
  return found.length > 0
}
