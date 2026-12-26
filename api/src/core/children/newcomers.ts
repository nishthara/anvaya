import type { CircleId, Input, Newcomer, PersonId } from '@anvaya/shared'
import { isAllowedIn, isHiddenFrom, isKnownIn, isNewTo, isParentOf } from '../../access/children-here'
import { nameFor } from '../../access/safe'
import { tellNew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'
import { named } from '../named'
import { changeChild } from './holding'
import { answerFor } from './showing'

/** As SQL over a parent of the child, and `place`: they are in that circle now. */
const isThere = (parent: string) => `exists (select 1 from circle_member here
  where here.circle_id = place.circle_id and here.person_id = ${parent} and here.removed_at is null)`
/** What a parent has said about whoever has this `place`, for the time they came last. Null when nothing. */
const said = (parent: string) => `(select is_yes from child_shown shown
  where shown.child_id = child.id and shown.circle_id = place.circle_id and shown.parent_id = ${parent}
    and shown.person_id = place.person_id and shown.coming_id = place.coming_id)`
const NEW_HERE = `place.removed_at is null and ${isAllowedIn('child.id', 'place.circle_id')}
  and ${isNewTo('child.id', 'place.circle_id', 'place.person_id')}`

/** Who came into a circle after a parent's yes, and sees nothing of the child there yet. */
export function createNewcomers(db: DatabasePort) {
  /** `not_found` as well once they have left, or came back since, or see the child already. */
  const answer = (
    parent: PersonId,
    { childId, newcomerId }: Input<'letNewcomerSee'>,
    isYes: boolean,
  ): Promise<'answered' | 'not_found'> =>
    changeChild(
      db,
      { childId, person: parent },
      () => Promise.resolve([]),
      async (tx) => {
        if (!(await isParentOf(tx, parent, childId))) return 'not_found'
        const [found] = await tx.query<{ circleId: CircleId; person: PersonId }>(
          `select place.circle_id as "circleId", place.person_id as person from circle_member place, child
              where place.coming_id = $1 and child.id = $2 and ${NEW_HERE} and ${isThere('$3')}`,
          [newcomerId, childId, parent],
        )
        if (!found) return 'not_found'
        await answerFor(tx, { childId, parent, isYes, coming: newcomerId, ...found })
        // Nobody else hears of any answer, and they only once they can see something.
        const hidden = await tx.query(`select 1 where ${isHiddenFrom('$1', '$2', '$3')}`, [
          childId,
          found.circleId,
          found.person,
        ])
        if (hidden.length === 0) await tellNew(tx, [found.person])
        return 'answered'
      },
    )

  return {
    /** Whoever isn't in that circle reads neither who it is, nor who they are to anybody. */
    of: (parent: PersonId): Promise<Newcomer[]> =>
      db.query<Newcomer>(
        `select place.coming_id as id, json_build_object('id', child.id, 'name', child.name) as child,
                json_build_object('id', circle.id, 'name', ${nameFor('circle', '$1')}) as circle,
                case when ${isThere('$1')} then
                  json_build_object('personId', person.id, 'name', ${nameFor('person', '$1')}) end as person,
                ${isKnownIn('child.id', 'circle.id')} as "isChildKnown",
                coalesce(${said('$1')}, false) as "saidYes", not coalesce(${said('$1')}, (select is_them from member_confirmation no where no.circle_id = place.circle_id
                  and no.person_id = place.person_id and no.said_by = $1 and no.said_themselves), true) as "isLater",
                ${isThere('$1')} and place.was_here_before and person.login_id is not null and not exists (
                  select 1 from member_confirmation known where known.circle_id = place.circle_id
                     and known.person_id = place.person_id and known.said_by = $1 and known.said_themselves) as "isUnconfirmed",
                (select coalesce(json_agg(${named('other')} order by other.name, other.id), '[]')
                   from guardian join person other on other.id = guardian.person_id
                  where guardian.child_id = child.id and guardian.agreed_at is not null and other.id <> $1
                    and ${isThere('other.id')} and ${said('other.id')} is not true) as "waitsFor"
           from guardian mine join child on child.id = mine.child_id
           join child_circle yes on yes.child_id = child.id and yes.person_id = mine.person_id
           join circle on circle.id = yes.circle_id
           join circle_member place on place.circle_id = circle.id join person on person.id = place.person_id
          where mine.person_id = $1 and mine.agreed_at is not null and circle.shut_at is null and ${NEW_HERE}
          order by place.came_at, place.coming_id, child.id`,
        [parent],
      ),
    letSee: (parent: PersonId, which: Input<'letNewcomerSee'>) => answer(parent, which, true),
    /** Only stops the asking. The yes is still there to be given. */
    keepFrom: (parent: PersonId, which: Input<'keepFromNewcomer'>) => answer(parent, which, false),
  }
}
