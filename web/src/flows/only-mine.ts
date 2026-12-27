import type { Entry, MemoryCard, Post, Profile } from '@anvaya/shared'
import type { Call } from '../api/client'
import { madeOf } from './held'
import type { Kept } from './looking'
import { createOlder } from './older'
import type { More, Older, TimelineItem } from './older'
import { createPage } from './page'
import type { PageFlow, PageState } from './page'
import { together } from './together'

/** What nobody else sees, as cards of a timeline. The last one made comes first. */
export interface OnlyMine {
  me: Profile
  timeline: TimelineItem[]
  more: More
}
export interface OnlyMineFlow extends PageFlow<OnlyMine> {
  /** What came before. Also to try again. */
  more: () => Promise<void>
  /**
   * Only what was taken back. These are their own, so nothing is covered when nobody is reached. And nothing rings when
   * they share one themselves from another phone, so it asks just as often while there is a live line.
   */
  kept: Pick<Kept, 'look'>
}

type Mine = Post | MemoryCard
type List = Pick<Older<Mine>, 'now' | 'more'>
/** Only its maker is told when, and all of these are theirs. */
const madeAt = ({ createdAt }: Mine) => createdAt ?? ''

/** How far back a list surely has everything. */
const reach = ({ items, more }: ReturnType<List['now']>) => {
  const last = items.at(-1)
  return more === 'none' || !last ? '' : madeAt(last)
}

function cardOf(one: Mine): TimelineItem {
  const isPost = 'media' in one
  const what = isPost ? { kind: 'post', post: one, memory: null } : { kind: 'memory', post: null, memory: one }
  const from = isPost ? one.author : one.owner
  const rest = { letter: null, turn: null, circles: [], private: true, isNew: false }
  return {
    entry: { ...what, ...rest, id: one.id, from, arrivedAt: madeAt(one), happened: one.happened } as unknown as Entry,
    isNew: false,
  }
}

export function createOnlyMine(call: Call, everyMs: number): OnlyMineFlow {
  const stays = ({ id }: Mine) => id
  const posts = createOlder<Post>((before) => call('seePosts', { private: true, before }), stays)
  const memories = createOlder<MemoryCard>((before) => call('seeMemories', { private: true, before }), stays)
  const lists: List[] = [posts, memories]

  const page = createPage(async (mayStay) => {
    const begun = [posts.begin(), memories.begin()] as const
    const all = await together(
      ...[call('seeProfile', {}), call('seePosts', { private: true }), call('seeMemories', { private: true })],
    )
    if (!all.ok) return all
    const [me, some, others] = all.data
    await Promise.all([begun[0](some, mayStay), begun[1](others, mayStay)])
    return { ok: true, data: { me } }
  }, everyMs)

  /** Nothing older than what both lists have in full, or something would push in between later. */
  function shown(): Pick<OnlyMine, 'timeline' | 'more'> {
    const seen = lists.map((list) => list.now())
    const until = seen.map(reach).sort().at(-1) ?? ''
    const items = seen.flatMap((list) => list.items).filter((one) => madeAt(one) >= until)
    const states = seen.map(({ more }) => more)
    const more = (['loading', 'failed', 'there'] as const).find((one) => states.includes(one)) ?? 'none'
    return { timeline: items.sort((a, b) => madeAt(b).localeCompare(madeAt(a))).map(cardOf), more }
  }
  const state = madeOf([page, posts, memories], (): PageState<OnlyMine> => {
    const now = page.now()
    return now.show === 'ready' ? { show: 'ready', data: { ...now.data, ...shown() } } : now
  })

  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close },
    async more() {
      // The one that holds the others up.
      const [first] = [...lists].sort((a, b) => reach(b.now()).localeCompare(reach(a.now())))
      await first?.more()
    },
    kept: { look: page.kept.look },
  }
}
