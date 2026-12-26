import type { ChildId, CircleId, PersonId } from '@anvaya/shared'
import { hasParentIn, isAllowedIn, whoKnows } from '../../access/children-here'
import { tellNew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'
import { isWaitingIn } from './waiting'

/**
 * Two parents in one circle, who both said yes to it, say it of each other: there nobody else has to be asked. It is
 * written down, so nothing vanishes for the others when one of them leaves. Not once somebody there was asked and others
 * don't see the child yet: then two parents could tell from it that somebody said no. Returns what is known since.
 * The circle and the children must be held.
 */
export async function parentsSay(tx: DatabasePort, childIds: ChildId[], circleId: CircleId): Promise<ChildId[]> {
  const known = await tx.query<{ id: ChildId }>(
    `insert into child_known (child_id, circle_id, how)
     select child.id, $2, 'parent' from child
      where child.id = any($1::uuid[]) and ${isAllowedIn('child.id', '$2')} and not ${isWaitingIn('child.id', '$2')} and (
        select count(*) >= 2 from guardian join circle_member place on place.person_id = guardian.person_id
         where guardian.child_id = child.id and guardian.agreed_at is not null
           and place.circle_id = $2 and place.removed_at is null)
     on conflict do nothing returning child_id as id`,
    [childIds, circleId],
  )
  return known.map(({ id }) => id)
}

/** A parent comes into a circle where the other one is, and the child may be there already. */
export async function parentComes(tx: DatabasePort, circleId: CircleId, person: PersonId): Promise<void> {
  const theirs = await tx.query<{ id: ChildId }>(
    `select id from child
      where id in (select child_id from guardian where person_id = $1 and agreed_at is not null)
        and id in (select child_id from child_circle where circle_id = $2) and ${hasParentIn('child.id', '$2')}
      order by id for update`,
    [person, circleId],
  )
  if (theirs.length === 0) return
  const known = await parentsSay(
    tx,
    theirs.map(({ id }) => id),
    circleId,
  )
  if (known.length > 0) await tellNew(tx, await whoKnows(tx, known, circleId))
}
