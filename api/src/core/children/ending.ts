import type { ChildId, CircleId, PersonId } from '@anvaya/shared'
import { isAllowedInAll, isUnanswered, KEEPS_PLACE, whoKnows } from '../../access/children-here'
import { startAnew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'
import { stopLettersFor } from '../letters'
import { unshareWhatIsFor } from '../sharing'
import { keepBackQuestionsFor } from '../stories'
import { nameNoChild } from '../tags'
import { keepFromWhoIsNew } from './showing'

interface Ending {
  childIds: ChildId[]
  circleId: CircleId
  now: Date
  /** Whether others could read that the child is there. If not, only those hear of it who lose something. */
  wasHere: boolean
}

/**
 * The one place for a child who isn't allowed in a circle any more. All that was made for them there goes at once. The
 * circle must be held first, and then the children.
 */
export async function endIn(tx: DatabasePort, { childIds, circleId, now, wasHere }: Ending) {
  // The nickname and the parents stand in lists, which nobody can be told to drop by name.
  if (wasHere) await startAnew(tx, await whoKnows(tx, childIds, circleId))
  await keepFromWhoIsNew(tx, childIds, { circleId })
  await unshareWhatIsFor(tx, childIds, circleId)
  const readers = await stopLettersFor(tx, { childIds, circleId, now })
  if (wasHere) await startAnew(tx, readers)
  await keepBackQuestionsFor(tx, childIds, circleId)
  await nameNoChild(tx, { childIds, circleId })
}

/** Takes these yeses back, and all that goes with them. */
export async function takeBackYes(
  tx: DatabasePort,
  { childId, circleId, now }: { childId: ChildId; circleId: CircleId; now: Date },
  of: PersonId | 'all',
): Promise<void> {
  const wasAllowed = await isAllowedInAll(tx, childId, [circleId])
  const waited = await tx.query(`select 1 where ${isUnanswered('$1', '$2')}`, [childId, circleId])
  const whose = of === 'all' ? null : of
  const which = 'child_id = $1 and circle_id = $2 and has_answered and ($3::uuid is null or person_id = $3)'
  const theirs = await tx.query(`select 1 from child_circle where ${which}`, [childId, circleId, whose])
  const ends = wasAllowed ? theirs.length > 0 : waited.length > 0
  // Before the yes goes, or nobody would count as somebody who could see it.
  if (ends) await endIn(tx, { childIds: [childId], circleId, now, wasHere: wasAllowed })
  await tx.query(`delete from child_circle where ${which}`, [childId, circleId, whose])
  // Nobody has to answer any more: a no is enough.
  if (ends) {
    await tx.query('delete from child_circle where child_id = $1 and circle_id = $2 and not has_answered', [
      childId,
      circleId,
    ])
  }
}

/** Once a parent has gone from somewhere: a child is in no circle without any of them. One that is closed for now waits. */
export async function endWithoutParents(tx: DatabasePort, childId: ChildId, now: Date): Promise<void> {
  const alone = await tx.query<{ id: CircleId }>(
    `select distinct circle_id as id from child_circle
      where child_id = $1 and not exists (
        select 1 from guardian join circle_member place on place.person_id = guardian.person_id
         where guardian.child_id = $1 and guardian.agreed_at is not null
           and place.circle_id = child_circle.circle_id and ${KEEPS_PLACE})
      order by 1`,
    [childId],
  )
  for (const { id } of alone) await takeBackYes(tx, { childId, circleId: id, now }, 'all')
}

/** As SQL over `child`: something in one of the circles in `$1` names them. */
const IS_NAMED_THERE = `child.id in (select child_id from child_circle where circle_id = any($1::uuid[])
  union select child_id from post join post_circle on post_id = post.id where circle_id = any($1::uuid[])
  union select child_id from letter where circle_id = any($1::uuid[])
  union select child_id from turn join thread on thread.id = thread_id where circle_id = any($1::uuid[])
  union select child_shelf.child_id from child_shelf join turn on turn.id = turn_id
         join thread on thread.id = thread_id where circle_id = any($1::uuid[])
  union select of_child_id from tag where circle_id = any($1::uuid[])
  union select tag_of_child_id from invitation where circle_id = any($1::uuid[]))`

/**
 * Every child that something in this circle names. Whoever changes a child holds the child first and then what was made
 * for it, so nothing of the circle may be held before this. The circle itself is locked already.
 */
export function holdChildrenOf(tx: DatabasePort, circleId: CircleId): Promise<{ id: ChildId }[]> {
  return tx.query<{ id: ChildId }>(`select id from child where ${IS_NAMED_THERE} order by id for update`, [[circleId]])
}

/**
 * Before circles go for good, and with them perhaps an account: all of theirs at once, in one order. Those that were only
 * made there count too, because their rows change with the circle. So do those about whom somebody was once asked there:
 * what was said goes with the circle, and with the profile.
 */
export async function holdBeforeTheyGo(
  tx: DatabasePort,
  { circleIds, parent }: { circleIds: CircleId[]; parent: PersonId | null },
): Promise<void> {
  await tx.query(
    `select 1 from child
      where circle_id = any($1::uuid[]) or ${IS_NAMED_THERE}
         or id in (select child_id from guardian where person_id = $2 and agreed_at is not null
                   union select child_id from whose_child where circle_id = any($1::uuid[])
                   union select child_id from child_known where circle_id = any($1::uuid[])
                   union select child_id from child_asked where circle_id = any($1::uuid[])
                   union select child_id from child_doubt where circle_id = any($1::uuid[]))
      order by id for update`,
    [circleIds, parent],
  )
}

/** The circle is one without children from now on. It must be held against any other change. */
export async function endAllIn(tx: DatabasePort, circleId: CircleId, now: Date): Promise<void> {
  const here = await holdChildrenOf(tx, circleId)
  if (here.length === 0) return
  await endIn(tx, { childIds: here.map(({ id }) => id), circleId, now, wasHere: true })
  await tx.query('delete from child_circle where circle_id = $1', [circleId])
}
