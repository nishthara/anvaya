import type { PersonId, SafetyThing } from '@anvaya/shared'
import { maySeeMemory } from '../../access/seeing-memories'
import { maySeePost } from '../../access/seeing-posts'
import type { DatabasePort } from '../../integrations/ports'

/** Only these two can change once others have them. */
const HAD = { post: maySeePost('$2', undefined, 'before'), memory: maySeeMemory('$2', undefined, 'before') }

/**
 * They had it until its author changed it a moment ago, so they can still report it. What is reported is what it says
 * now, because nothing older is kept.
 */
export async function hadIt(db: DatabasePort, personId: PersonId, { kind, id }: SafetyThing): Promise<boolean> {
  if (kind !== 'post' && kind !== 'memory') return false
  return (await db.query(`select 1 from ${kind} where ${kind}.id = $1 and ${HAD[kind]}`, [id, personId])).length > 0
}
