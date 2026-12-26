import type { Input, PersonId, WhoseChild, WhoseChildId } from '@anvaya/shared'
import { isAllowedIn, isAllowedInAll, isNewTo, isParentOf } from '../../access/children-here'
import type { Named } from '../../access/children-here'
import { nameFor } from '../../access/safe'
import { tellNew } from '../../access/sight'
import { isStillIn } from '../../access/still-in'
import type { DatabasePort } from '../../integrations/ports'
import { named } from '../named'
import { changeChild } from './holding'
import { askAdmins, isKnownNow, noteAsked, saidNo } from './waiting'
import type { Place, WaitingNeeds } from './waiting'

/** Each of them reads the nickname, so nobody can show it to a whole circle this way. */
const MOST = 5
/** Whom all parents asked in one circle, also those who are none any more. */
const MOST_TOGETHER = 10

type NotAsked = 'not_found' | 'child_not_allowed_here' | 'must_join_first' | 'too_many_tries'

export interface WhoseNeeds extends WaitingNeeds {
  /** Sends what was noted, once the change is there. */
  wake: () => void
}

/**
 * As SQL over `whose_child`: the parent it is about. Whoever asked, or the other one, if the first is no longer a parent or
 * not in the circle. So nobody who asks and goes leaves the other one without a way.
 */
const ASKER = `(select asker.person_id from guardian asker join circle_member place on place.person_id = asker.person_id
  where asker.child_id = whose_child.child_id and asker.agreed_at is not null
    and place.circle_id = whose_child.circle_id and place.removed_at is null
  order by array_position(whose_child.asked_by, asker.person_id), asker.person_id limit 1)`

/** Another one once it is about somebody else, so no answer about one parent ever counts for the other. */
const QUESTION_ID = `overlay(overlay(md5(whose_child.id::text || ${ASKER}::text) placing '4' from 13) placing '8' from 17)::uuid`

/** As SQL: they are or were a parent of it, or are asked to be one. Nobody says it of themselves. */
const isTheirParent = (child: Named, person: Named) => `(
  exists (select 1 from guardian any_of where any_of.child_id = ${child} and any_of.person_id = ${person})
  or exists (select 1 from was_parent where child_mark = mark_of(${child}) and was_parent.person_id = ${person}))`

/**
 * As SQL over `whose_child`: whether whoever was asked hears of it. A parent and they are in the circle, the child is
 * allowed there, they haven't blocked that parent, they are none themselves, and the parents have shown them the child.
 */
const IS_HEARD = `${ASKER} is not null
  and ${isAllowedIn('whose_child.child_id', 'whose_child.circle_id')}
  and not ${isNewTo('whose_child.child_id', 'whose_child.circle_id', 'whose_child.person_id')}
  and not exists (select 1 from block where by_id = whose_child.person_id and block.person_id = ${ASKER})
  and not ${isTheirParent('whose_child.child_id', 'whose_child.person_id')}
  and exists (select 1 from circle_member place
        where place.circle_id = whose_child.circle_id and place.removed_at is null and place.person_id = whose_child.person_id)`

/**
 * As SQL over `place`: whether they can say whose child it is. Neither whoever was ever a parent of it or is asked to be
 * one, nor whoever hasn't been shown the child there: whoever is asked reads the nickname.
 */
export const couldSay = (child: Named) => `place.removed_at is null
  and not ${isTheirParent(child, 'place.person_id')}
  and not ${isNewTo(child, 'place.circle_id', 'place.person_id')}`

/** Whether a child is really the child of whoever says so. Somebody else in the circle says it. Owns: whose_child, child_known, child_asked, child_doubt. */
export function createWhose(needs: WhoseNeeds) {
  const { db, tellDoubt, wake } = needs
  return {
    askAdmins: () => askAdmins(needs),

    /** Asked of the same person twice, it is one question. */
    ask: (by: PersonId, { personId, ...place }: Input<'askWhoseChild'>): Promise<'asked' | NotAsked> =>
      changeChild(
        db,
        { childId: place.childId, person: by },
        () => Promise.resolve([place.circleId]),
        async (tx) => {
          const refused = await whyNotAsk(tx, by, { ...place, personId })
          if (refused === 'already') {
            await noteToo(tx, by, { ...place, personId })
            return 'asked'
          }
          if (refused) return refused
          await tx.query(
            'insert into whose_child (child_id, circle_id, person_id, asked_by) values ($1, $2, $3, array[$4::uuid])',
            [place.childId, place.circleId, personId, by],
          )
          await noteAsked(tx, place)
          const heard = await tx.query(
            `select 1 from whose_child where child_id = $1 and circle_id = $2 and person_id = $3 and ${IS_HEARD}`,
            [place.childId, place.circleId, personId],
          )
          if (heard.length > 0) await tellNew(tx, [personId])
          return 'asked'
        },
      ),

    askedOf: (person: PersonId): Promise<WhoseChild[]> =>
      db.query<WhoseChild>(
        `select ${QUESTION_ID} as id, child.name as child, ${named('asker')} as "askedBy",
                json_build_object('id', circle.id, 'name', ${nameFor('circle', '$1')}) as circle
           from whose_child join child on child.id = whose_child.child_id
           join circle on circle.id = whose_child.circle_id join person asker on asker.id = ${ASKER}
          where whose_child.person_id = $1 and is_theirs is null and ${IS_HEARD}
          order by whose_child.created_at, whose_child.id`,
        [person],
      ),

    /** The first answer counts. */
    async answer(
      person: PersonId,
      { questionId, isTheirs }: Input<'answerWhoseChild'>,
    ): Promise<'answered' | 'not_found'> {
      const [asked] = await questionOf(db, person, questionId)
      if (!asked) return 'not_found'
      const answered = await changeChild(
        db,
        { childId: asked.childId, person },
        () => Promise.resolve([asked.circleId]),
        async (tx) => {
          const [still] = await questionOf(tx, person, questionId)
          if (!still) return 'not_found'
          if (still.isAnswered) return 'answered'
          await tx.query('update whose_child set is_theirs = $2 where id = $1', [still.id, isTheirs])
          if (isTheirs) await isKnownNow(tx, still)
          else {
            const doubt = await saidNo(tx, still, { about: still.askedBy, by: person })
            if (doubt.isTold) await tellDoubt(tx, doubt.id)
          }
          return 'answered'
        },
      )
      if (answered === 'answered' && !isTheirs) wake()
      return answered
    },
  }
}

interface Question extends Place {
  id: string
  askedBy: PersonId
  isAnswered: boolean
}

const questionOf = (db: DatabasePort, person: PersonId, id: WhoseChildId) =>
  db.query<Question>(
    `select id, child_id as "childId", circle_id as "circleId", ${ASKER} as "askedBy", is_theirs is not null as "isAnswered"
       from whose_child where person_id = $2 and ${IS_HEARD} and ${QUESTION_ID} = $1`,
    [id, person],
  )

/** It stays one question. Whoever asks it as well reads whom they asked, as if nobody had before. */
const noteToo = (tx: DatabasePort, by: PersonId, { childId, circleId, personId }: Place & { personId: PersonId }) =>
  tx.query(
    `update whose_child set asked_by = array_append(asked_by, $4::uuid)
      where child_id = $1 and circle_id = $2 and person_id = $3 and not $4 = any(asked_by)`,
    [childId, circleId, personId, by],
  )

async function whyNotAsk(
  tx: DatabasePort,
  by: PersonId,
  { childId, circleId, personId }: Place & { personId: PersonId },
): Promise<NotAsked | 'already' | null> {
  if (!(await isParentOf(tx, by, childId)) || !(await isStillIn(tx, by, [circleId]))) return 'not_found'
  if (!(await isAllowedInAll(tx, childId, [circleId]))) return 'child_not_allowed_here'
  const [who] = await tx.query<{ hasJoined: boolean }>(
    `select person.login_id is not null as "hasJoined" from circle_member place join person on person.id = place.person_id
      where place.circle_id = $2 and place.person_id = $3 and ${couldSay('$1')} for key share of person`,
    [childId, circleId, personId],
  )
  if (!who) return 'not_found'
  if (!who.hasJoined) return 'must_join_first'
  const all = await tx.query<{ id: PersonId; isMine: boolean }>(
    `select person_id as id, $3 = any(asked_by) as "isMine"
       from whose_child where child_id = $1 and circle_id = $2`,
    [childId, circleId, by],
  )
  const mine = all.filter(({ isMine }) => isMine)
  const isAmong = (some: { id: PersonId }[]) => some.some(({ id }) => id === personId)
  if (isAmong(mine)) return 'already'
  // Before anybody looks whether they were asked by somebody else, so that the answer never says so.
  if (mine.length >= MOST || all.length >= MOST_TOGETHER) return 'too_many_tries'
  return isAmong(all) ? 'already' : null
}
