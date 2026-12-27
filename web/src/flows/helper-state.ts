import type { HelperFor, HelperItem, HelperReply, LetterId, Output, ThreadId, TurnId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { PageTrouble, Refused } from './page'

/** Something to hear, on its own page. */
export type HelperThing = { from: string | null } & (
  { kind: 'letter'; letterId: LetterId } | { kind: 'question' | 'story' | 'reply'; turnId: TurnId; threadId: ThreadId }
)

/** What to show for a tap. It may have misunderstood, so say whom or what it understood, and open nothing by itself. */
export type HelperOffer =
  | { is: 'nothing' }
  | ({ is: 'person' } & HelperFor)
  /** Two people could be meant. `choose` one. */
  | { is: 'choice'; choices: HelperReply['choices'] }
  | { is: 'things'; things: HelperThing[] }
  /** It isn't sure, or can't. Offer the ordinary pages. */
  | { is: 'ways' }

export type HelperTrouble =
  | 'offline'
  | 'no_microphone'
  /** They pressed twice in a moment, which nobody means. */
  | 'too_short'
  /** It can't listen now, or the day's money is used up. */
  | 'unavailable'
  /** The ten minutes are over. The next press begins anew. */
  | 'over'
  | 'said_not_them'
  | 'you_blocked_them'
  | 'failed'

export interface Talking {
  show: 'here'
  /**
   * What the big button does now. `ready` and `greeting`, `answering` while it speaks: a press listens. `listening`: a
   * press stops. `opening`: the phone asks whether we may listen. `thinking`: nothing.
   */
  is: 'ready' | 'greeting' | 'opening' | 'listening' | 'thinking' | 'answering'
  /** What it said last. Null before the first press. */
  says: string | null
  offer: HelperOffer
  trouble: HelperTrouble | null
}

export type HelperState =
  | { show: 'loading' }
  | { show: PageTrouble }
  /** Only their yes to AI is missing. `answer` is null until they gave one here. */
  | { show: 'may_we'; answer: boolean | null; isWorking: boolean; trouble: PageTrouble | null }
  /** There is none now. Everything else works. */
  | { show: 'off' }
  | Talking

const TROUBLE: Partial<Record<Refused, HelperTrouble>> = {
  offline: 'offline',
  helper_unavailable: 'unavailable',
  // They have said as much as one person can send in a day.
  too_many_files: 'unavailable',
  storage_full: 'unavailable',
  not_found: 'over',
  said_not_them: 'said_not_them',
  you_blocked_them: 'you_blocked_them',
}
export const helperTroubleOf = (error: Refused): HelperTrouble => TROUBLE[error] ?? 'failed'

/** It says no more than three of them aloud. Home has them all. */
const MOST_SHOWN = 3
const MOST_PAGES = 5

/** What it understood, with the places to open. */
export async function offerIn(call: Call, reply: HelperReply): Promise<HelperOffer> {
  if (reply.for) return { is: 'person', ...reply.for }
  if (reply.choices.length > 0) return { is: 'choice', choices: reply.choices }
  const things = await placesOf(call, reply.open ? [reply.open] : reply.news.slice(0, MOST_SHOWN))
  return things.length > 0 ? { is: 'things', things } : { is: 'ways' }
}

/** The helper knows a turn, and its page is that of the thread. Whatever isn't new any more is left out. */
async function placesOf(call: Call, items: HelperItem[]): Promise<HelperThing[]> {
  const threads = items.some(({ kind }) => kind !== 'letter')
    ? await threadsOf(call, items)
    : new Map<string, ThreadId>()
  return items.flatMap((item): HelperThing[] => {
    if (item.kind === 'letter') return [{ kind: 'letter', letterId: item.id, from: item.from }]
    const threadId = threads.get(item.id)
    return threadId ? [{ kind: item.kind, turnId: item.id, threadId, from: item.from }] : []
  })
}

async function threadsOf(call: Call, items: { kind: string; id: string }[]): Promise<Map<string, ThreadId>> {
  const found = new Map<string, ThreadId>()
  const isMissing = () => items.some(({ kind, id }) => kind !== 'letter' && !found.has(id))
  let before: string | null = null
  for (let page = 0; page < MOST_PAGES && isMissing(); page += 1) {
    const news: Result<Output<'seeNews'>> = await call('seeNews', before === null ? {} : { before })
    if (!news.ok) break
    for (const { turnId, threadId } of news.data.items) found.set(turnId, threadId)
    before = news.data.next
    if (before === null) break
  }
  return found
}

/** Something was taken away, and it may be this. The same offer when all of it is still there. */
export async function stillThere(call: Call, offer: HelperOffer): Promise<HelperOffer> {
  switch (offer.is) {
    case 'nothing':
    case 'ways':
      return offer
    case 'person':
      return (await placesNow(call)).has(`${offer.circleId} ${offer.personId}`) ? offer : { is: 'ways' }
    case 'choice': {
      const people = new Set([...(await placesNow(call))].map((place) => place.split(' ')[1]))
      const choices = offer.choices.filter(({ personId }) => people.has(personId))
      return left(offer, choices.length, offer.choices.length, { is: 'choice', choices })
    }
    case 'things': {
      const things = await thingsNow(call, offer.things)
      return left(offer, things.length, offer.things.length, { is: 'things', things })
    }
  }
}

function left(before: HelperOffer, count: number, of: number, now: HelperOffer): HelperOffer {
  if (count === of) return before
  return count === 0 ? { is: 'ways' } : now
}

/** Who is in which of their circles, as "circle person". Nobody when we can't ask. */
async function placesNow(call: Call): Promise<Set<string>> {
  const circles = await call('seeCircles', {})
  if (!circles.ok) return new Set()
  return new Set(circles.data.items.flatMap(({ id, members }) => members.map((one) => `${id} ${one.id}`)))
}

async function thingsNow(call: Call, things: HelperThing[]): Promise<HelperThing[]> {
  const turns = things.flatMap((one) => (one.kind === 'letter' ? [] : [{ kind: one.kind, id: one.turnId }]))
  const threads = turns.length > 0 ? await threadsOf(call, turns) : new Map<string, ThreadId>()
  const are = await Promise.all(
    things.map(async (one) =>
      one.kind === 'letter' ? (await call('seeLetter', { letterId: one.letterId })).ok : threads.has(one.turnId),
    ),
  )
  return things.filter((_one, i) => are[i])
}
