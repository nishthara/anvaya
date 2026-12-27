import type { CircleAtHome, Entry, NewsItem, Output, PersonId } from '@anvaya/shared'
import type { Result } from '../api/client'

/** Something said in a conversation, or a post, letter or memory. */
export type NewThing =
  { is: 'said'; key: string; at: string; said: NewsItem } | { is: 'shared'; key: string; at: string; entry: Entry }

export interface WhatsNew {
  /** The one thing to show large: an answer, else a question, else a letter only for them, else what came last. */
  first: NewThing | null
  /** The next few. */
  others: NewThing[]
  /** There is more on their own timeline, or there may be. */
  isMore: boolean
  /** Say "nothing new" only then. It is false too when nobody could look, or not far enough back. */
  isNothing: boolean
}

/** More than that isn't calm any more. */
const MOST_OTHERS = 3

type Timeline = Result<Output<'seeTimeline'>>
interface Seen {
  me: PersonId
  circles: Pick<CircleAtHome, 'hasNew'>[]
  news: NewsItem[]
  timeline: Timeline
}

export function whatsNew({ me, circles, news, timeline }: Seen): WhatsNew {
  const said = news.map((one): NewThing => ({ is: 'said', key: one.turnId, at: one.arrivedAt, said: one }))
  const [first = null, ...rest] = [...said, ...sharedIn(timeline)].sort(
    (one, other) => rankOf(one, me) - rankOf(other, me) || other.at.localeCompare(one.at),
  )
  const sawAll = timeline.ok && timeline.data.next === null && !circles.some(({ hasNew }) => hasNew)
  return {
    first,
    others: rest.slice(0, MOST_OTHERS),
    isMore: rest.length > MOST_OTHERS || (first === null && !sawAll),
    isNothing: first === null && sawAll,
  }
}

/** What was said is in the news already. */
const sharedIn = (timeline: Timeline): NewThing[] =>
  (timeline.ok ? timeline.data.items : [])
    .filter(({ isNew, post, letter, memory }) => isNew && (post ?? letter ?? memory) !== null)
    .map((entry) => ({ is: 'shared', key: entry.id, at: entry.arrivedAt, entry }))

export const isOnlyFor = (me: PersonId, { letter }: Pick<Entry, 'letter'>) => letter?.to?.personId === me

function rankOf(one: NewThing, me: PersonId): number {
  if (one.is === 'shared') return isOnlyFor(me, one.entry) ? 2 : 3
  return { story: 0, question: 1, reply: 3 }[one.said.kind]
}
