import type { Child, ChildId, CircleId, Named, Newcomer, PersonId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { together } from './together'

/** With `child_not_allowed`: a circle where not every parent has said yes to this child, or to showing them this person. */
export interface NotAllowedIn {
  circleId: CircleId
  /** Then `allowChild` says it. Say before that everybody there will see the nickname. */
  needsMyYes: boolean
  /** Others whose yes is missing. We don't know why, so never say that they said no. */
  waitsFor: Named[]
  /** The child is allowed there, but whoever is asked came later. Then `allowChild` lets this one person see the child. */
  isNew?: Newcomer
  /** Nobody else there has said yet whose child it is. Nothing to press here: lead to the child's page, where they can ask. */
  isUnconfirmed?: true
}

/** For whom it is, when it is for one of their children. */
export interface ForOne {
  /** Those they look after. Empty when there are none, and then there is nothing to choose. */
  children: Child[]
  /**
   * Who hears or sees it learns the nickname, and it waits ten minutes before it opens. Say both beside the button.
   */
  forChild: ChildId | null
  notAllowed: NotAllowedIn[]
}

/** `childId`: they came from the page of this child. It is never left out silently. */
export async function childrenFor(call: Call, childId: string | undefined): Promise<Result<ForOne>> {
  const seen = await call('seeChildren', {})
  const nobody = { forChild: null, notAllowed: [] }
  if (childId === undefined) return { ok: true, data: { children: seen.ok ? seen.data.items : [], ...nobody } }
  if (!seen.ok) return seen
  const { items: children } = seen.data
  const child = children.find(({ id }) => id === childId)
  return child ? { ok: true, data: { ...nobody, children, forChild: child.id } } : { ok: false, error: 'not_found' }
}

export const asForChild = (forChild: ChildId | null) => (forChild === null ? {} : { forChildId: forChild })

/** Of these circles, those where the child isn't allowed. */
export async function whereNotAllowed(
  call: Call,
  { childId, me }: { childId: ChildId; me: PersonId },
  circleIds: CircleId[],
): Promise<NotAllowedIn[]> {
  const all = await together(call('seeChildCircles', { childId }), call('seeParents', { childId }))
  // Their own yes can be said twice, so then that is all we ask for.
  if (!all.ok) return circleIds.map((circleId) => ({ circleId, needsMyYes: true, waitsFor: [] }))
  const [{ items: places }, { items: parents }] = all.data
  const others = parents.filter(({ personId, hasAgreed }) => hasAgreed && personId !== me)
  return circleIds.flatMap((circleId) => {
    const place = places.find((one) => one.circleId === circleId)
    if (place?.isAllowed) return []
    const waitsFor = place ? place.waitsFor.filter(({ personId }) => personId !== me) : others
    return [
      { circleId, needsMyYes: !place?.saidYes, waitsFor: waitsFor.map(({ personId, name }) => ({ personId, name })) },
    ]
  })
}

/** What is missing before this one person can get something for the child: a yes to the circle, or to them. */
export async function whyNotAsked(
  call: Call,
  { childId, me }: { childId: ChildId; me: PersonId },
  { circleId, personId }: { circleId: CircleId; personId: PersonId },
): Promise<NotAllowedIn[]> {
  const missing = await whereNotAllowed(call, { childId, me }, [circleId])
  if (missing.length > 0) return missing
  const seen = await call('seeNewcomers', {})
  const isThem = ({ child, circle, person }: Newcomer) =>
    child.id === childId && circle.id === circleId && person?.personId === personId
  const isNew = seen.ok ? seen.data.items.find(isThem) : undefined
  if (isNew) return [{ circleId, needsMyYes: !isNew.saidYes, waitsFor: isNew.waitsFor, isNew }]
  const isHidden = await isUnconfirmedIn(call, childId, circleId)
  return isHidden ? [{ circleId, needsMyYes: false, waitsFor: [], isUnconfirmed: true }] : []
}

/** The same for a post, or a letter: `personId` when it is for one person there. */
export const whyNotSent = (
  call: Call,
  who: { childId: ChildId; me: PersonId },
  circleIds: CircleId[],
  personId: PersonId | undefined,
): Promise<NotAllowedIn[]> => {
  const [circleId] = circleIds
  return personId && circleId ? whyNotAsked(call, who, { circleId, personId }) : whereNotAllowed(call, who, circleIds)
}

async function isUnconfirmedIn(call: Call, childId: ChildId, circleId: CircleId): Promise<boolean> {
  const places = await call('seeChildCircles', { childId })
  const place = places.ok ? places.data.items.find((one) => one.circleId === circleId) : undefined
  return ['asked', 'to_ask', 'nobody_to_ask'].includes(place?.parentIs ?? '')
}

/** Their own yes, to each of these that waits for it. Null when none does. */
export async function sayYesTo(call: Call, childId: ChildId, places: NotAllowedIn[]): Promise<Result<unknown> | null> {
  const mine = places.filter(({ needsMyYes }) => needsMyYes)
  if (mine.length === 0) return null
  const said = await Promise.all(
    mine.map(({ circleId, isNew }) =>
      isNew ? call('letNewcomerSee', { childId, newcomerId: isNew.id }) : call('allowChild', { childId, circleId }),
    ),
  )
  return said.find(({ ok }) => !ok) ?? { ok: true, data: null }
}
