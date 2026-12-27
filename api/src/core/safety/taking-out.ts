import type { CircleId } from '@anvaya/shared'
import type { DatabasePort } from '../../integrations/ports'
import type { Which } from './things'

/** Of a post or memory, from before `taken_down` held that. The thing must be held. */
export async function isTakenOut(tx: DatabasePort, { kind, id }: Which, circleIds: CircleId[]): Promise<boolean> {
  const out = await tx.query(
    `select 1 from taken_out join safety_check looked on looked.id = taken_out.check_id
      where looked.${kind}_id = $1 and taken_out.circle_id = any($2::uuid[])`,
    [id, circleIds],
  )
  return out.length > 0
}
