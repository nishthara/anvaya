import type { Circle } from '@anvaya/shared'
import type { Call } from '../../web/src/api/client'
import { send } from './circles'
import type { List } from './home'
import { allowChild, twoCircles } from './parents'
import type { TwoCircles } from './parents'
import { must } from './people'
import { picturePost } from './safety'

type Home = Pick<Circle, 'id'>
export interface What {
  kind: 'post' | 'memory' | 'turn'
  id: string
}
export interface TakenDown {
  id: string
  kind: What['kind']
  isReply: boolean
  said?: 'question' | 'story' | 'side' | 'reply'
  circleId: string
  author: { personId: string; name: string | null }
  takenAt: string
  isAskedFor: boolean
  mayOpen: boolean
  adminsLetItBack: boolean
}
export interface DownHere {
  id: string
  circleId: string
  mayReturn: boolean
  hasAsked: boolean
  admins: 'not_asked' | 'waiting' | 'closed' | 'ended'
}
export interface MaybeDown {
  circles?: string[] | null
  takenDown?: DownHere[]
}

export const takeDown = (call: Call, { id }: Home, what: What) => send<object>(call, 'takeDown', { circleId: id, what })
export const seeTakenDown = (call: Call) => send<List<TakenDown>>(call, 'seeTakenDown', {})
export const openTakenDown = (call: Call, takenDownId: string) =>
  send<{ text: string | null; media: { id: string; kind: string }[] }>(call, 'openTakenDown', { takenDownId })
export const letItBack = (call: Call, takenDownId: string) => send<object>(call, 'letItBack', { takenDownId })
export const askForItBack = (call: Call, takenDownId: string) => send<object>(call, 'askForItBack', { takenDownId })
export const askAdmins = (call: Call, takenDownId: string) =>
  send<object>(call, 'askAdminsAboutIt', { takenDownId, letsAnAdminSeeIt: true })

/** Meera's child is allowed in the family's circle, where Arjun and Raman are too. */
export async function childAtHome(): Promise<TwoCircles> {
  const family = await twoCircles()
  must(await allowChild(family.meera.call, family.child.id, family.circle))
  return family
}

/** Arjun posts a picture, and everybody at home sees it. */
export async function herPicture(family: TwoCircles, seen = 'the garden'): Promise<What> {
  const { postId } = await picturePost(family, seen)
  await family.world.settle()
  return { kind: 'post', id: postId }
}

/** What its author reads of it. */
export async function downOf(call: Call, { kind, id }: What): Promise<DownHere[]> {
  if (kind === 'turn') throw new Error('A turn is read in its thread')
  const seen = await (kind === 'post'
    ? send<MaybeDown>(call, 'seePost', { postId: id })
    : send<MaybeDown>(call, 'seeMemory', { memoryId: id }))
  return must(seen).takenDown ?? []
}
export async function onlyDown(call: Call, what: What): Promise<DownHere> {
  const [only, ...others] = await downOf(call, what)
  if (!only || others.length > 0) throw new Error('Expected it to be down in one circle')
  return only
}
