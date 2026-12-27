import type { CircleAtHome, Entry, NewsItem, Output, PersonId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'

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
  /** Everything new, for a page that keeps its shape while it is open. */
  all: NewThing[]
  /** Nothing is missing in `all`. */
  isAll: boolean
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
  const all = [...said, ...sharedIn(timeline)].sort(
    (one, other) => rankOf(one, me) - rankOf(other, me) || other.at.localeCompare(one.at),
  )
  const [first = null, ...rest] = all
  const isAll = timeline.ok && timeline.data.next === null
  // A circle says that something is new, and it isn't here.
  const isMissing = first === null && circles.some(({ hasNew }) => hasNew)
  return {
    ...{ first, all, isAll },
    others: rest.slice(0, MOST_OTHERS),
    isMore: rest.length > MOST_OTHERS || !isAll || isMissing,
    isNothing: first === null && isAll && !isMissing,
  }
}

/** Every post, letter and memory that they haven't opened. */
export const seeUnopened = (call: Call): Promise<Timeline> => call('seeTimeline', { unopened: true, limit: 50 })

/** The same, but asked for only when it may have changed. The timer of an open page asks often, and mostly for nothing. */
export function keepUnopened(call: Call) {
  let kept: Timeline | null = null
  let changes = 0
  return {
    changed() {
      changes += 1
      kept = null
    },
    now: async (): Promise<Timeline> => {
      if (kept) return kept
      const before = changes
      const answer = await seeUnopened(call)
      // What changed while it was asked for may be missing in it.
      if (answer.ok && before === changes) kept = answer
      return answer
    },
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
