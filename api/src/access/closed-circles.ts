import { CircleId } from '@anvaya/shared'
import type { PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'

/** As SQL over `circle` and `place`: they were in it until somebody who ran it closed it. */
export const WAS_IN_IT = 'place.removed_at = circle.closed_at'

/** As SQL over the same: they ran it then, and no admin has closed it as well. */
export const MAY_BRING_BACK = `(${WAS_IN_IT} and place.role = 'core' and circle.shut_at is null)`

export async function mayBringBack(db: DatabasePort, personId: PersonId, circleId: string): Promise<boolean> {
  if (!CircleId.safeParse(circleId).success) return false
  const rows = await db.query(
    `select 1 from circle join circle_member place on place.circle_id = circle.id
      where circle.id = $1 and place.person_id = $2 and ${MAY_BRING_BACK}`,
    [circleId, personId],
  )
  return rows.length > 0
}
