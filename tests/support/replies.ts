import type { Circle, HasReplies, Reply } from '@anvaya/shared'
import type { Call } from '../../web/src/api/client'
import { send } from './circles'
import type { Someone } from './circles'
import type { List } from './home'
import { sends } from './media'
import { must } from './people'
import { SPOKEN } from './made/sound'
import type { World } from './world'

type Home = Pick<Circle, 'id'>
export const under = (kind: HasReplies['kind'], id: string): HasReplies => ({ kind, id })

export const sendReply = (call: Call, { id }: Home, to: object, more: object = {}) =>
  send<Reply>(call, 'sendReply', { circleId: id, to, text: null, recordingId: null, ...more })
export const seeReplies = (call: Call, { id }: Home, to: HasReplies, paging: object = {}) =>
  send<List<Reply> & { next: string | null }>(call, 'seeReplies', { circleId: id, ...to, ...paging })

/** Says something there, and waits until it was looked at. Gives back its id. */
export async function replies(
  world: World,
  { call }: Pick<Someone, 'call'>,
  circle: Home,
  to: HasReplies,
  text: string,
) {
  const { id } = must(await sendReply(call, circle, to, { text }))
  await world.settle()
  return id
}
export const speaks = (world: World, { call }: Pick<Someone, 'call'>) =>
  sends(world, call, SPOKEN['audio/webm']({ minutes: 1 }), { kind: 'voice', contentType: 'audio/webm' })

/** The words of all that somebody finds there, or why they find nothing. */
export async function readsUnder({ call }: Pick<Someone, 'call'>, circle: Home, to: HasReplies) {
  const seen = await seeReplies(call, circle, to)
  return seen.ok ? seen.data.items.map(({ text }) => text) : seen.error
}
