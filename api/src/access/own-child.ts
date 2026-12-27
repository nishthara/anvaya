import type { ChildId, CircleId, PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'
import { isAllowedInAll, isParentOf, isShownTo } from './children-here'
import { holding } from './in-line'
import { holdEveryPlaceIn, isStillIn } from './still-in'

/** Only a parent hears that a child isn't allowed somewhere. To anybody else there is no such child. */
export type NotForChild = 'not_found' | 'child_not_allowed_here'

interface For {
  forChildId: ChildId | null | undefined
  circleIds: CircleId[]
  /** When it is for one person: they must see the child there, or it would lie hidden from them, and nobody would know. */
  to?: PersonId | undefined
  /** For a letter: everybody in these circles stays there meanwhile. */
  holdsEveryone?: boolean
}

/**
 * Why this can't be made for that child in all of these circles. Null as well when it is for no child. Until the
 * transaction ends, neither the profile nor any yes to these circles can go.
 *
 * It comes before anything else in the change. It holds the circles first, also the one where the child's profile was
 * made, then the adult's places in them, and then the child. That is how a circle or an account closes, and how somebody
 * is taken out, so nobody waits for the other.
 */
export async function whyNotForChild(
  tx: DatabasePort,
  adult: PersonId,
  { forChildId, circleIds, to, holdsEveryone = false }: For,
): Promise<NotForChild | null> {
  const home = await homeOfTheirs(tx, adult, forChildId)
  // Whether they are in all of these is for whoever asks to say.
  await isStillIn(tx, adult, [...circleIds, ...(home ?? [])])
  if (forChildId === null || forChildId === undefined) return null
  // Whoever leaves holds their place and then the children, so all the places come before the child here too.
  if (holdsEveryone) await holdEveryPlaceIn(tx, circleIds)
  // Nobody else waits for whatever is just happening to the child: that alone would say that there is one.
  if (!home || !(await holdChild(tx, adult, forChildId))) return 'not_found'
  return (await isOpenTo(tx, forChildId, circleIds, to)) ? null : 'child_not_allowed_here'
}

/** Where the profile of their child was made, for whoever holds other circles first. Null when it isn't a child of theirs. */
export async function homeOfTheirs(
  tx: DatabasePort,
  adult: PersonId,
  childId: ChildId | null | undefined,
): Promise<CircleId[] | null> {
  if (childId === null || childId === undefined || !(await isParentOf(tx, adult, childId))) return null
  return homesOf(tx, [childId])
}

const isOpenTo = async (tx: DatabasePort, childId: ChildId, circleIds: CircleId[], person: PersonId | undefined) =>
  (await isAllowedInAll(tx, childId, circleIds)) && (!person || (await isShownTo(tx, childId, circleIds, person)))

/** False when it is gone, or not theirs any more. */
export async function holdChild(tx: DatabasePort, adult: PersonId, childId: ChildId): Promise<boolean> {
  await tx.query(holding('child', 'id = $1', 'key share'), [childId])
  return isParentOf(tx, adult, childId)
}

/** Where the profiles of these children were made. Whoever holds a circle before this asks holds these with it, in one order. */
export async function homesOf(tx: DatabasePort, childIds: ChildId[]): Promise<CircleId[]> {
  const homes = await tx.query<{ id: CircleId }>(
    'select distinct circle_id as id from child where id = any($1::uuid[]) and circle_id is not null',
    [childIds],
  )
  return homes.map(({ id }) => id)
}
