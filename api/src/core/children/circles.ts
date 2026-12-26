import type { ChildCircle, ChildHere, ChildId, CircleId, Input, PersonId } from '@anvaya/shared'
import {
  hasParentIn,
  isAllowedIn,
  isAllowedInAll,
  isKnownIn,
  isHiddenFrom,
  isParentOf,
  isWithoutChildren,
  whoKnows,
} from '../../access/children-here'
import { nameFor } from '../../access/safe'
import { tellNew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'
import { named } from '../named'
import { takeBackYes } from './ending'
import { changeChild } from './holding'
import { parentsSay } from './known'
import { hasSaidYes, showToAll } from './showing'
import { couldSay } from './whose'

/**
 * As SQL over `circle`, for the child $1: whether others see them there, and else why not. Nothing says that somebody
 * said no: it is as if they hadn't answered.
 */
const PARENT_IS = `case
  when not ${isAllowedIn('$1', 'circle.id')} then null
  when ${isKnownIn('$1', 'circle.id')} then (
    select case how when 'before' then 'from_before' else 'known' end from child_known
     where child_known.child_id = $1 and child_known.circle_id = circle.id)
  when exists (select 1 from whose_child where whose_child.child_id = $1 and whose_child.circle_id = circle.id) then 'asked'
  when exists (select 1 from circle_member place join person on person.id = place.person_id
                where place.circle_id = circle.id and person.login_id is not null and ${couldSay('$1')}) then 'to_ask'
  else 'nobody_to_ask' end`

/** As SQL over `whose_child`: this parent, $2, asked it, and is in that circle now. The other one never reads who
 * was asked, not from the order of the names either. */
const IS_MINE = `$2 = any(whose_child.asked_by) and exists (
  select 1 from circle_member mine
   where mine.circle_id = whose_child.circle_id and mine.person_id = $2 and mine.removed_at is null)`

type NotAllowed = 'not_found' | 'circle_without_children'

/** In which circles a child may be. Each parent says it for themselves. Owns: child_circle. */
export function createChildCircles(db: DatabasePort, now: () => Date) {
  return {
    /** Every circle that one of the parents has said yes to, whoever is in it, but for one that an admin has closed. */
    of: (parent: PersonId, childId: ChildId): Promise<ChildCircle[]> =>
      db.query<ChildCircle>(
        `select circle.id as "circleId", ${nameFor('circle', '$2')} as name, ${isAllowedIn('$1', 'circle.id')} as "isAllowed",
                exists (select 1 from child_circle yes
                         where yes.child_id = $1 and yes.circle_id = circle.id and yes.person_id = $2
                           and yes.has_answered) as "saidYes",
                (select coalesce(json_agg(${named('person')} order by person.name, person.id), '[]')
                   from guardian join person on person.id = guardian.person_id
                  where guardian.child_id = $1 and guardian.agreed_at is not null and not exists (
                    select 1 from child_circle yes where yes.child_id = $1 and yes.circle_id = circle.id
                                                     and yes.person_id = guardian.person_id and yes.has_answered)) as "waitsFor",
                ${PARENT_IS} as "parentIs",
                (select coalesce(json_agg(${named('person')} order by person.name, person.id), '[]')
                   from whose_child join person on person.id = whose_child.person_id
                  where whose_child.child_id = $1 and whose_child.circle_id = circle.id and ${IS_MINE}) as asked
           from circle where circle.id in (select circle_id from child_circle where child_id = $1) and circle.shut_at is null
          order by circle.created_at, circle.id`,
        [childId, parent],
      ),

    /** Everybody in the circle may ask. */
    childrenIn: (viewer: PersonId, circleId: CircleId): Promise<ChildHere[]> =>
      db.query<ChildHere>(
        `select child.id, child.name,
                (select coalesce(json_agg(json_build_object('personId', person.id, 'name', ${nameFor('person', '$2')})
                                          order by person.name, person.id), '[]')
                   from guardian join person on person.id = guardian.person_id
                   join circle_member place on place.person_id = person.id and place.circle_id = $1 and place.removed_at is null
                  where guardian.child_id = child.id and guardian.agreed_at is not null) as parents
           from child where child.id in (select child_id from child_circle where circle_id = $1)
            and ${isAllowedIn('child.id', '$1')} and ${hasParentIn('child.id', '$1')}
            and not ${isHiddenFrom('child.id', '$1', '$2')}
            and exists (select 1 from circle_member mine
                         where mine.circle_id = $1 and mine.person_id = $2 and mine.removed_at is null)
          order by child.name, child.id`,
        [circleId, viewer],
      ),

    /** For everybody who is there now. Pressed twice, it is one yes, and says nothing about whoever came since. */
    allow: (parent: PersonId, { childId, circleId }: Input<'allowChild'>): Promise<'allowed' | NotAllowed> =>
      changeChild(
        db,
        { childId, person: parent },
        () => Promise.resolve([circleId]),
        async (tx) => {
          const refused = await whyNotAllow(tx, parent, { childId, circleId })
          if (refused) return refused
          const wasAllowed = await isAllowedInAll(tx, childId, [circleId])
          const isAgain = await hasSaidYes(tx, { childId, circleId, parent })
          await tx.query(
            `insert into child_circle (child_id, circle_id, person_id) values ($1, $2, $3)
             on conflict (child_id, circle_id, person_id) do update set has_answered = true`,
            [childId, circleId, parent],
          )
          if (!isAgain) await showToAll(tx, { childId, circleId, parent })
          // While the other parent's yes is missing nobody hears of the first.
          const isNew = !wasAllowed && (await isAllowedInAll(tx, childId, [circleId]))
          const known = await parentsSay(tx, [childId], circleId)
          if (isNew || known.length > 0) await tellNew(tx, await whoKnows(tx, [childId], circleId))
          return 'allowed'
        },
      ),

    /** Never says whether there was a yes, or such a circle. */
    keepOut: (parent: PersonId, { childId, circleId }: Input<'keepChildOut'>): Promise<'kept_out' | 'not_found'> =>
      changeChild(
        db,
        { childId, person: parent },
        () => Promise.resolve([circleId]),
        async (tx) => {
          if (!(await isParentOf(tx, parent, childId))) return 'not_found'
          await takeBackYes(tx, { childId, circleId, now: now() }, parent)
          return 'kept_out'
        },
      ),
  }
}

/** One that no parent is in is as if it weren't there, and so is one that only somebody else's child is in. */
async function whyNotAllow(
  tx: DatabasePort,
  parent: PersonId,
  { childId, circleId }: Input<'allowChild'>,
): Promise<NotAllowed | null> {
  if (!(await isParentOf(tx, parent, childId))) return 'not_found'
  const known = await tx.query(
    `select 1 where ${hasParentIn('$1', '$2')} and (
       exists (select 1 from circle_member mine
                where mine.circle_id = $2 and mine.person_id = $3 and mine.removed_at is null)
       or exists (select 1 from child_circle yes where yes.child_id = $1 and yes.circle_id = $2))`,
    [childId, circleId, parent],
  )
  if (known.length === 0) return 'not_found'
  return (await isWithoutChildren(tx, circleId)) ? 'circle_without_children' : null
}
