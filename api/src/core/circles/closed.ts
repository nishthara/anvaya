import type { CircleId, ClosedCircle, Closure, PersonId } from '@anvaya/shared'
import { MAY_BRING_BACK, mayBringBack, WAS_IN_IT } from '../../access/closed-circles'
import { mayHear } from '../../access/hearing'
import { nameFor } from '../../access/safe'
import { isComing, maySeeLetter } from '../../access/seeing-letters'
import { maySeeMemory } from '../../access/seeing-memories'
import { isMemoryOpenIn, isPostOpenIn, maySeePost, SOON } from '../../access/seeing-posts'
import { maySeeReading } from '../../access/seeing-readings'
import { peopleIn, startAnew, tellNew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'
import { asDays } from '../days'
import { endAllIn, holdChildrenOf } from '../children'
import { stopLettersIn } from '../letters'
import { forgetWaitingIn } from '../sharing'
import { endLinksIn } from '../stories'
import { isoTime } from '../time'
import type { Trash } from '../trash'
import { forgetVoicesIn } from '../voices'
import { lockCircle, mayBeInOneMore } from './places'
import type { CircleLimits } from './places'

export interface ClosedNeeds {
  db: DatabasePort
  now: () => Date
  limits: CircleLimits
  /** For how many days a closed circle can be brought back. */
  keepClosed: number | 'never'
}

/** Circles that somebody who ran them has closed, until they are deleted for good. */
export function createClosedCircles({ db, now, limits, keepClosed }: ClosedNeeds) {
  const days = keepClosed === 'never' ? null : asDays(keepClosed)
  return {
    async closure(viewer: PersonId, circleId: CircleId): Promise<Closure> {
      const needs = (await knowsOfNothing(db, viewer, circleId, now())) ? 'yes' : 'name_and_proof'
      return { needs, keptForDays: days }
    },

    /** The last one first. */
    closedOf: (person: PersonId): Promise<ClosedCircle[]> =>
      db.query<ClosedCircle>(
        `select circle.id, ${nameFor('circle', '$1')} as name,
                ${isoTime(`(circle.closed_at + $2::int * interval '1 day')`)} as "goneForGoodAt"
           from circle join circle_member place on place.circle_id = circle.id
          where place.person_id = $1 and ${MAY_BRING_BACK} order by circle.closed_at desc, circle.id`,
        [person, days],
      ),

    /** Everybody who was in it then and still has a place comes back with it, but nobody who had left before. */
    bringBack: (actor: PersonId, circleId: CircleId): Promise<'back' | 'not_found' | 'too_many_circles'> =>
      db.transaction(async (tx) => {
        await lockCircle(tx, circleId)
        if (!(await mayBringBack(tx, actor, circleId))) return 'not_found'
        if (!(await mayBeInOneMore(tx, actor, limits))) return 'too_many_circles'
        const back = await tx.query<{ id: PersonId }>(
          `update circle_member place set removed_at = null from circle, person
            where circle.id = $1 and place.circle_id = circle.id and person.id = place.person_id
              and person.name is not null and ${WAS_IN_IT}
            returning place.person_id as id`,
          [circleId],
        )
        await tx.query(
          `update circle set closed_at = null, opened_on = (now() at time zone 'utc')::date where id = $1`,
          [circleId],
        )
        await tellNew(
          tx,
          back.map(({ id }) => id),
        )
        return 'back'
      }),
  }
}

/**
 * It is gone for everybody at once, because every rule about who may see what asks who is in it. What could still reach
 * somebody, or was somebody's yes to being used or shown there, ends for good. The circle must be locked `for update`.
 */
export async function closeForNow(
  tx: DatabasePort,
  circleId: CircleId,
  { trash, now }: { trash: Pick<Trash, 'add'>; now: Date },
): Promise<void> {
  await startAnew(tx, await peopleIn(tx, [circleId]))
  await forgetVoicesIn(tx, trash, circleId)
  // After those who lent a voice, and before the letters, as whoever changes a child does.
  await holdChildrenOf(tx, circleId)
  await endLinksIn(tx, circleId)
  await stopLettersIn(tx, circleId, now)
  await endAllIn(tx, circleId, now)
  await forgetWaitingIn(tx, circleId)
  await tx.query(
    `update invitation set expires_at = now()
      where circle_id = $1 and joined_at is null and declined_at is null and expires_at > now()`,
    [circleId],
  )
  await tx.query('update circle set closed_at = now() where id = $1', [circleId])
  await tx.query(
    `update circle_member set removed_at = closed_at, pin = null from circle
      where circle.id = circle_id and circle_id = $1 and removed_at is null`,
    [circleId],
  )
}

/**
 * Whether nobody has asked, posted, written, shared or recorded anything there that this person knows of. Whatever only
 * others know of doesn't count, or being asked for the name would tell them that it is there.
 */
export async function knowsOfNothing(
  db: DatabasePort,
  viewer: PersonId,
  circleId: CircleId,
  now: Date,
): Promise<boolean> {
  const known = [
    `select 1 from turn join thread on thread.id = turn.thread_id where thread.circle_id = $1 and ${mayHear('$2', SOON)}`,
    `select 1 from post join post_circle at on at.post_id = post.id
      where at.circle_id = $1 and (post.author_id = $2 or ${isPostOpenIn('at', '$2', SOON)}) and ${maySeePost('$2', SOON)}`,
    `select 1 from memory join memory_circle at on at.memory_id = memory.id
      where at.circle_id = $1 and (memory.owner_id = $2 or ${isMemoryOpenIn('at', SOON)}) and ${maySeeMemory('$2', SOON)}`,
    `select 1 from letter where circle_id = $1 and (${maySeeLetter('$2', '$3', SOON)} or exists (
       select 1 from letter_delivery mine
        where mine.letter_id = letter.id and mine.person_id = $2 and ${isComing('mine', '$2', '$3', SOON)}))`,
    `select 1 from reading where circle_id = $1 and ${maySeeReading('$2')}`,
  ]
  const [found] = await db.query<{ is: boolean }>(
    `select ${known.map((one) => `exists (${one})`).join(' or ')} as is`,
    [circleId, viewer, now.toISOString()],
  )
  return found?.is === false
}

/**
 * Somebody closes their account. Where nobody else with an account ran a closed circle, nobody could ever bring it
 * back. One that an admin has closed too stays until that has ended. Their circles must be locked.
 */
export async function closedForNobodyElse(tx: DatabasePort, person: PersonId): Promise<CircleId[]> {
  const alone = await tx.query<{ id: CircleId }>(
    `select circle.id from circle join circle_member place on place.circle_id = circle.id
      where place.person_id = $1 and ${WAS_IN_IT} and circle.shut_at is null and not exists (
        select 1 from circle_member other join person on person.id = other.person_id
         where other.circle_id = circle.id and other.person_id <> $1 and other.removed_at = circle.closed_at
           and person.login_id is not null and other.role = 'core')
      order by circle.id`,
    [person],
  )
  return alone.map(({ id }) => id)
}
