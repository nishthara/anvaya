import type { Circle } from '@anvaya/shared'
import type { Call } from '../../web/src/api/client'
import { AGE_BANDS } from './children'
import type { Child } from './children'
import { joins } from './timelines'
import { relativeIn, send, setRole, startAlone } from './circles'
import type { Someone } from './circles'
import type { List } from './home'
import { must } from './people'
import { safeFamily } from './safety'
import type { SafeFamily } from './safety'
import { asksWhoseChild } from './world'
import type { World } from './world'

type Home = Pick<Circle, 'id'>
interface Named {
  personId: string
  name: string | null
}
export interface ChildCircle {
  circleId: string
  name: string
  isAllowed: boolean
  saidYes: boolean
  waitsFor: Named[]
  /** Whether others there see the child, and why not yet. */
  parentIs: 'known' | 'from_before' | 'asked' | 'to_ask' | 'nobody_to_ask' | null
  asked: Named[]
}

export const childrenIn = (call: Call, { id }: Home) =>
  send<List<{ id: string; name: string; parents: Named[] }>>(call, 'seeCircleChildren', { circleId: id })
export const circlesOf = (call: Call, childId: string) => send<List<ChildCircle>>(call, 'seeChildCircles', { childId })
export const allowChild = (call: Call, childId: string, { id }: Home) =>
  send<object>(call, 'allowChild', { childId, circleId: id })
export const keepChildOut = (call: Call, childId: string, { id }: Home) =>
  send<object>(call, 'keepChildOut', { childId, circleId: id })
export const seeParents = (call: Call, childId: string) =>
  send<List<Named & { hasAgreed: boolean }>>(call, 'seeParents', { childId })
export const askParent = (call: Call, childId: string, { id }: Pick<Someone, 'id'>) =>
  send<object>(call, 'askParent', { childId, personId: id })
export const takeBackAsking = (call: Call, childId: string, { id }: Pick<Someone, 'id'>) =>
  send<object>(call, 'takeBackAsking', { childId, personId: id })
export const parentRequests = (call: Call) =>
  send<List<{ childId: string; name: string; askedBy: Named; circles: { circleId: string; name: string }[] }>>(
    call,
    'seeParentRequests',
    {},
  )
export const becomeParent = (call: Call, childId: string, circles: Home[] = []) =>
  send<object>(call, 'becomeParent', { childId, iAmTheirGuardian: true, circleIds: circles.map(({ id }) => id) })
export const stepBack = (call: Call, childId: string) => send<object>(call, 'stepBack', { childId })
export const keepOutChildren = (call: Call, { id }: Home, withoutChildren = true) =>
  send<Circle>(call, 'changeCircle', { circleId: id, withoutChildren })

/** Asks somebody in the circle whether whoever asks is really the parent. */
export const askWhoseChild = (call: Call, childId: string, { id: circleId }: Home, { id }: Pick<Someone, 'id'>) =>
  send<object>(call, 'askWhoseChild', { childId, circleId, personId: id })
export interface WhoseChild {
  id: string
  child: string
  circle: { id: string; name: string }
  askedBy: Named
}
export const seeWhoseChild = (call: Call) => send<List<WhoseChild>>(call, 'seeWhoseChild', {})
export const answerWhoseChild = (call: Call, questionId: string, isTheirs: boolean) =>
  send<object>(call, 'answerWhoseChild', { questionId, isTheirs })
/** Says so to everything that they are asked. */
export async function saysOfAll(call: Call, isTheirs: boolean): Promise<void> {
  for (const { id } of must(await seeWhoseChild(call)).items) must(await answerWhoseChild(call, id, isTheirs))
}
/** The parent asks this person in the circle whose child it is, and they say that it is the parent's. Others see it then. */
export async function confirms(parent: Call, childId: string, circle: Home, asked: Call): Promise<void> {
  must(await askWhoseChild(parent, childId, circle, must(await send<Pick<Someone, 'id'>>(asked, 'seeProfile', {}))))
  await saysOfAll(asked, true)
}
/** Since somebody was asked. After that an admin looks, whether they said no or nothing. */
export async function aWeekGoesBy(world: Pick<World, 'db' | 'tick'>): Promise<void> {
  await world.db.query(`update child_asked set asked_at = asked_at - interval '7 days'`)
  await world.tick()
}
export interface Doubt {
  id: string
  openedAt: string
  decision: 'waiting' | 'open' | 'closed'
  isShown: boolean
  isGone: boolean
  somebodySaidNo: boolean
  mayDecide: boolean
  version: number
}
export const seeDoubts = (call: Call) => send<List<Doubt>>(call, 'seeDoubts', {})
export const askWhoseDoubt = (call: Call, doubtId: string) =>
  send<{ people: { as: string; personId: string; name: string; email: string | null }[] }>(call, 'askWhoseDoubt', {
    doubtId,
    because: 'child_in_danger',
  })
export const decideDoubt = (call: Call, { id, version }: Doubt, decision: 'open' | 'closed') =>
  send<object>(call, 'decideDoubt', { doubtId: id, version, decision })

/** One question about whose child it is that waits for an answer, and one that a no has brought to the admins. */
export async function questionAndDoubt(world: World, parent: Call, circle: Home, asked: Someone) {
  await asksWhoseChild(world)
  const ask = async (name: string) => {
    const child = must(await send<Child>(parent, 'createChild', { circleId: circle.id, ...BUJJI, name }))
    must(await allowChild(parent, child.id, circle))
    must(await askWhoseChild(parent, child.id, circle, asked))
  }
  await ask('Bujji')
  await saysOfAll(asked.call, false)
  await aWeekGoesBy(world)
  await ask('Chinnu')
  const doubts = await world.db.query<{ id: string }>('select id from child_doubt')
  return { questionId: must(await seeWhoseChild(asked.call)).items[0]?.id, doubtId: doubts.rows[0]?.id }
}

/** Somebody who came into a circle after a parent's yes, and can't see the child there yet. */
export interface Newcomer {
  id: string
  child: { id: string; name: string }
  circle: { id: string; name: string }
  person: Named | null
  isChildKnown: boolean
  saidYes: boolean
  isLater: boolean
  isUnconfirmed: boolean
  waitsFor: Named[]
}
export const seeNewcomers = (call: Call) => send<List<Newcomer>>(call, 'seeNewcomers', {})
export const letNewcomerSee = (call: Call, childId: string, newcomerId: string) =>
  send<object>(call, 'letNewcomerSee', { childId, newcomerId })
export const keepFromNewcomer = (call: Call, childId: string, newcomerId: string) =>
  send<object>(call, 'keepFromNewcomer', { childId, newcomerId })
/** Says yes to everybody who is new to this child, as this parent. */
export async function letsAllSee(call: Call, childId: string): Promise<void> {
  for (const { id, child, person } of must(await seeNewcomers(call)).items)
    if (child.id === childId && person) must(await letNewcomerSee(call, childId, id))
}

export const BUJJI = { name: 'Bujji', ageBand: AGE_BANDS[1], iAmTheirGuardian: true }

export interface TwoCircles extends SafeFamily {
  /** Meera's child, allowed nowhere yet. Meera and Arjun both run the family's circle. */
  child: Child
  /** Meera runs it, and Arjun and Suresh are in it. */
  cousins: Circle
  suresh: Someone
}

export async function twoCircles(): Promise<TwoCircles> {
  const family = await safeFamily()
  const { world, arjun, meera, circle } = family
  must(await setRole(arjun.call, circle, meera.id, 'core'))
  const cousins = must(await startAlone(meera.call, 'Cousins'))
  const suresh = await relativeIn(world, cousins, 'Suresh')
  await joins(world, cousins, arjun)
  const child = must(await send<Child>(meera.call, 'createChild', { circleId: circle.id, ...BUJJI }))
  return { ...family, child, cousins, suresh }
}

/** Arjun has said yes to being the other parent, and to these circles. */
export async function bothParents({ arjun, meera, child }: TwoCircles, circles: Home[] = []): Promise<void> {
  for (const one of circles) must(await allowChild(meera.call, child.id, one))
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id, circles))
}
export type { World }
