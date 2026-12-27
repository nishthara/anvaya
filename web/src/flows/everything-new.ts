import type { Entry, Member, NewsItem, Profile } from '@anvaya/shared'
import type { Call } from '../api/client'
import { madeOf } from './held'
import type { Flow } from './held'
import { asList } from './looking'
import type { KeptList } from './looking'
import { createOlder } from './older'
import type { More, Older } from './older'
import { createPage } from './page'
import type { PageState } from './page'
import { together } from './together'
import { asSaid, newestFirst, sharedIn } from './whats-new'
import type { NewThing } from './whats-new'

export interface EverythingNew {
  me: Profile
  /** Of all their circles, for `nameIn`. */
  members: Member[]
  /** The newest first. A question stays until it is heard, and everything else until it is opened. */
  things: NewThing[]
  more: More
}

export interface EverythingNewFlow extends Flow<PageState<EverythingNew>> {
  open: () => Promise<void>
  close: () => void
  more: () => Promise<void>
  kept: KeptList
}

type Said = NewsItem & { id: string }
const withId = (one: NewsItem): Said => ({ ...one, id: one.turnId })

/** All that is new to somebody: what was said, and every post, letter and memory they haven't opened, as one list. */
export function createEverythingNew({ call, everyMs }: { call: Call; everyMs: number }): EverythingNewFlow {
  async function seeSaid(before?: string) {
    const news = await call('seeNews', { before })
    return news.ok ? { ok: true as const, data: { ...news.data, items: news.data.items.map(withId) } } : news
  }
  const seeShared = (before?: string) => call('seeTimeline', { unopened: true, before })
  const said = createOlder<Said>(seeSaid, ({ arrivedAt }) => arrivedAt)
  const shared = createOlder<Entry>(seeShared, ({ arrivedAt }) => arrivedAt)

  async function load(mayStay: () => boolean) {
    const [beginSaid, beginShared] = [said.begin(), shared.begin()]
    const all = await together(call('seeProfile', {}), call('seeCircles', {}), seeSaid(), seeShared())
    if (!all.ok) return all
    const [me, circles, news, timeline] = all.data
    await Promise.all([beginSaid(news, mayStay), beginShared(timeline, mayStay)])
    return { ok: true as const, data: { me, members: circles.items.flatMap(({ members }) => members) } }
  }

  const page = createPage(load, everyMs)
  const state = madeOf([page, said, shared], (): PageState<EverythingNew> => {
    const now = page.now()
    return now.show === 'ready' ? { show: 'ready', data: { ...now.data, ...asOne(said, shared) } } : now
  })

  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close, kept: asList(page.kept) },
    async more() {
      const from = shownFrom(said, shared)
      // Only the list that ends first, because nothing older is shown before what may be between.
      await Promise.all([said, shared].filter((list) => goesOnAt(list) === from).map((list) => list.more()))
    },
  }
}

type List = Pick<Older<{ arrivedAt: string; id: string }>, 'now'>

/** Until when a list is known. Null for one that is all here. */
function goesOnAt(list: List): string | null {
  const { items, more } = list.now()
  return more === 'none' ? null : (items.at(-1)?.arrivedAt ?? null)
}

/** Both lists are known from then on. */
function shownFrom(...lists: List[]): string {
  return lists.map((list) => goesOnAt(list) ?? '').reduce((one, other) => (one > other ? one : other))
}

function asOne(said: Older<Said>, shared: Older<Entry>): Pick<EverythingNew, 'things' | 'more'> {
  const from = shownFrom(said, shared)
  const things = [...said.now().items.map(asSaid), ...sharedIn(shared.now().items)]
  const waiting = [said.now().more, shared.now().more]
  return {
    things: newestFirst(things.filter(({ at }) => at >= from)),
    more: (['loading', 'failed', 'there'] as const).find((is) => waiting.includes(is)) ?? 'none',
  }
}
