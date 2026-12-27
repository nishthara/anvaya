import type { Call } from '../../web/src/api/client'
import { send } from './circles'
import { must } from './people'
import { everyPage, seeTimeline } from './timelines'
import type { Entry, Paging } from './timelines'

export interface Mine {
  kind: 'post' | 'turn' | 'letter' | 'memory'
  id: string
}
export const mine = (kind: Mine['kind'], id: string): Mine => ({ kind, id })

export const addToJustMe = (call: Call, what: Mine) => send<object>(call, 'addToJustMe', { what })
export const takeOutOfJustMe = (call: Call, { kind, id }: Mine) => send<object>(call, 'takeOutOfJustMe', { kind, id })
export const seeJustMe = (call: Call, paging: Paging = {}) => seeTimeline(call, { ...paging, justMe: true })

/** Everything that stands in their Just me, the newest first. */
export async function entriesOf(call: Call): Promise<Entry[]> {
  return (await everyPage((paging) => seeJustMe(call, paging), {})).flatMap(({ items }) => items)
}
/** What each is. Of a conversation, its thread. */
export const inJustMe = async (call: Call) => (await entriesOf(call)).map(({ id, turn }) => turn?.threadId ?? id)

/** What the mark on it says, on each thing that has one. */
export async function isMarked(call: Call, { kind, id }: Mine, threadId = ''): Promise<boolean> {
  if (kind === 'turn') {
    const { turns } = must(await call('seeThread', { threadId: threadId }))
    return turns.find((turn) => turn.id === id)?.inJustMe === true
  }
  const [asks, named] = (
    { post: ['seePost', 'postId'], letter: ['seeLetter', 'letterId'], memory: ['seeMemory', 'memoryId'] } as const
  )[kind]
  return must(await send<{ inJustMe?: true }>(call, asks, { [named]: id })).inJustMe === true
}
