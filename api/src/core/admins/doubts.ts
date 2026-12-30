import type { ChildId, CircleId, Doubt, Input, Output, PersonId } from '@anvaya/shared'
import { holdBeside, holdChildren } from '../../access/in-line'
import { whoKnows } from '../../access/children-here'
import { settle } from '../children'
import { startAnew, tellNew } from '../../access/sight'
import type { DatabasePort, SignInPort } from '../../integrations/ports'
import { isoTime } from '../time'
import { writeDown } from './records'

export interface DoubtsNeeds {
  db: DatabasePort
  signIn: Pick<SignInPort, 'emailOf'>
}

/** As SQL: whoever is or ever was a parent of that child hears of no doubt about it. */
const isAboutThem = (admin: string) => `(${admin} = any(child_doubt.about) or exists (
  select 1 from was_parent where child_mark = child_doubt.child_mark and person_id = ${admin}))`

/**
 * As SQL: it is hidden from them. So is what is about a circle that they are or were in: they would read that a child there
 * is hidden from them, and nobody decides about their own family. If that is every admin, the child stays hidden.
 * While a circle is deleted and can still be brought back, nobody has to decide.
 */
export const isHiddenFromAdmin = (admin: string) => `(${isAboutThem(admin)} or not child_doubt.is_told or exists (
  select 1 from circle_member place where place.circle_id = child_doubt.circle_id and place.person_id = ${admin})
  or exists (select 1 from circle where circle.id = child_doubt.circle_id and circle.closed_at is not null))`

/** Expects their id as $1. Whoever was asked themselves decides nothing, whatever they said. */
const SHOWN = `child_doubt.id, ${isoTime('opened_at')} as "openedAt", decision, version,
  child_doubt.child_id is null as "isGone",
  child_doubt.child_id is not null and not hides as "isShown",
  said_no <> '{}' as "somebodySaidNo",
  not ($1 = any(said_no) or exists (
    select 1 from whose_child where whose_child.child_id = child_doubt.child_id and whose_child.person_id = $1)) as "mayDecide"`

/** As SQL: a doubt waits that this admin may decide. */
export const HAS_DOUBT = `exists (select 1 from (
  select ${SHOWN} from child_doubt where decision = 'waiting' and not ${isHiddenFromAdmin('$1')}) doubt where "mayDecide")`

type NotDecided = 'not_found' | 'not_yours_to_decide' | 'look_again'

/** What somebody said against a parent, or what nobody said for them, for the two admins. It says nothing of the child but that there is one. */
export function createDoubts({ db, signIn }: DoubtsNeeds) {
  const find = async (on: DatabasePort, admin: PersonId, id: string): Promise<Doubt | null> => {
    const [doubt] = await on.query<Doubt>(
      `select ${SHOWN} from child_doubt where id = $2 and not ${isHiddenFromAdmin('$1')}`,
      [admin, id],
    )
    return doubt ?? null
  }

  /** What an admin did, about whom, so that nobody reads a line about themselves. */
  async function note(
    tx: DatabasePort,
    by: PersonId,
    did: 'asked_who' | 'let_through' | 'kept_closed',
    { id }: Doubt,
    more: Parameters<typeof writeDown>[4],
  ) {
    const about = await tx.query<{ id: PersonId }>(
      `select unnest(about) as id from child_doubt where id = $1
       union select person_id from was_parent where child_mark = (select child_mark from child_doubt where id = $1)
       union select person_id from circle_member where circle_id = (select circle_id from child_doubt where id = $1)`,
      [id],
    )
    await writeDown(tx, by, did, { id, inTheirCircle: false, whose: about.map((one) => one.id) }, more)
  }

  return {
    /** What waits comes first, and of that the oldest. */
    all: (admin: PersonId): Promise<Doubt[]> =>
      db.query<Doubt>(
        `select ${SHOWN} from child_doubt where not ${isHiddenFromAdmin('$1')}
          order by decision <> 'waiting', opened_at, child_doubt.id`,
        [admin],
      ),

    async whoItIs(
      admin: PersonId,
      { doubtId, because }: Input<'askWhoseDoubt'>,
    ): Promise<Output<'askWhoseDoubt'> | null> {
      const found = await find(db, admin, doubtId)
      if (!found) return null
      await note(db, admin, 'asked_who', found, { because })
      const people = await db.query<{
        as: 'says_parent' | 'said_no'
        id: PersonId
        name: string
        loginId: string | null
      }>(
        `select said.as, person.id, coalesce(person.wanted_name, person.name) as name, login_id as "loginId"
           from (select 'says_parent' as as, 1 as place, unnest(about) as id from child_doubt where id = $1
                 union all select 'said_no', 2, unnest(said_no) from child_doubt where id = $1) said
           join person on person.id = said.id order by said.place, person.name, person.id`,
        [doubtId],
      )
      return {
        people: await Promise.all(
          people.map(async ({ as, id, name, loginId }) => ({
            ...{ as, personId: id, name },
            email: loginId === null ? null : await signIn.emailOf(loginId),
          })),
        ),
      }
    },

    decide: (
      admin: PersonId,
      { doubtId, decision, version, reason }: Input<'decideDoubt'>,
    ): Promise<'decided' | NotDecided> =>
      db.transaction(async (tx) => {
        const place = await holdPlace(tx, doubtId)
        const found = await find(tx, admin, doubtId)
        if (!found) return 'not_found'
        if (!found.mayDecide) return 'not_yours_to_decide'
        if (found.version !== version) return 'look_again'
        await note(tx, admin, decision === 'open' ? 'let_through' : 'kept_closed', found, { reason: reason ?? null })
        // Read before anything is hidden, or nobody would count as somebody who could see it.
        const knew = place ? await whoKnows(tx, [place.childId], place.circleId) : []
        await tx.query('update child_doubt set decision = $2, hides = $3 where id = $1', [
          doubtId,
          decision,
          decision === 'closed',
        ])
        if (place) await carryOut(tx, place, { knew, isShown: found.isShown, shows: decision === 'open' })
        return 'decided'
      }),
  }
}

interface Place {
  childId: ChildId
  circleId: CircleId
}

/** The circle first and then the child, as everybody does who changes something about where a child may be. */
async function holdPlace(tx: DatabasePort, doubtId: string): Promise<Place | null> {
  const [place] = await tx.query<Place>(
    `select child_id as "childId", circle_id as "circleId" from child_doubt
      where id = $1 and child_id is not null`,
    [doubtId],
  )
  if (place) {
    await holdBeside(tx, [place.circleId], 'share')
    await holdChildren(tx, 'id = $1', [place.childId])
  }
  const held = await tx.query<{ isThere: boolean }>(
    `select child_id is not null as "isThere" from child_doubt where id = $1 for update`,
    [doubtId],
  )
  return place && held[0]?.isThere ? place : null
}

async function carryOut(
  tx: DatabasePort,
  { childId, circleId }: Place,
  { knew, isShown, shows }: { knew: PersonId[]; isShown: boolean; shows: boolean },
): Promise<void> {
  if (shows) {
    await tx.query(
      `insert into child_known (child_id, circle_id, how) values ($1, $2, 'admin')
       on conflict (child_id, circle_id) do update set how = excluded.how`,
      [childId, circleId],
    )
  }
  await settle(tx, { childId, circleId })
  if (shows === isShown) return
  // The nickname stands in lists, which nobody can be told to drop by name.
  if (shows) await tellNew(tx, await whoKnows(tx, [childId], circleId))
  else await startAnew(tx, knew)
}
