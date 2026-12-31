import type { CircleId, HasReplies, PostId, Reply } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold, madeOf } from './held'
import { createOlder } from './older'
import type { More } from './older'
import { createPage } from './page'
import type { KeptPage, PageState, Refused } from './page'

/** Why a reply wasn't deleted. */
export type ReplyTrouble = 'offline' | 'signed_out' | 'failed'
const TROUBLE: Partial<Record<Refused, ReplyTrouble>> = { offline: 'offline', sign_in_required: 'signed_out' }

/** `reply` is null once it is gone. Only its place stays, so nothing comes under a finger. `by`: what they did themselves. */
export type ReplyLine =
  { id: PostId; reply: Reply; by: null } | { id: PostId; reply: null; by: 'deleted' | 'taken_out' | null }

export interface RepliesPage {
  /** The oldest first. Each stays where it is until `showNew`, or until the page is opened again. */
  lines: ReplyLine[]
  /** What came before the first. */
  more: More
  /** Somebody has replied since. Never say how many. */
  isSomebodyNew: boolean
  doing: 'nothing' | 'working'
  /** `of`: which reply it is about. */
  trouble: { of: PostId; why: ReplyTrouble } | null
}

export interface RepliesFlow extends KeptPage<RepliesPage> {
  /** Those before the first. Also to try again. */
  more: () => Promise<void>
  showNew: () => void
  /** Their own. Ask once before, unless nobody has seen it yet. Says whether it worked. */
  remove: (id: PostId) => Promise<boolean>
  /** Say it once `useTakingDown` has taken one out. */
  tookOut: (id: PostId) => void
}

interface Shown extends Pick<RepliesPage, 'lines' | 'isSomebodyNew'> {
  /** Loaded already, from before the first line. */
  hasEarlier: boolean
  /** Nothing is from before the first line. */
  isAll: boolean
  /** When the first line was sent. */
  from: string
}

const lineOf = (reply: Reply): ReplyLine => ({ id: reply.id, reply, by: null })

/**
 * What people said under a post, a letter or a memory, in one circle. `not_found` where that isn't there for them: then show nothing.
 * Not everybody may find the same ones under a memory. The backend never says so, so there is nothing to say here either.
 */
export function createReplies(call: Call, to: HasReplies, circleId: CircleId, everyMs?: number): RepliesFlow {
  const where = { circleId, ...to }
  const older = createOlder<Reply>(
    async (before) => {
      const seen = await call('seeReplies', { ...where, before })
      return seen.ok ? { ok: true, data: newestFirst(seen.data) } : seen
    },
    ({ at }) => at,
  )
  const shown = hold<Shown | null>(null)
  const did = hold<Pick<RepliesPage, 'doing' | 'trouble'>>({ doing: 'nothing', trouble: null })
  const theirDoing = new Map<PostId, 'deleted' | 'taken_out'>()
  let asksForOlder = false

  const page = createPage(async (mayStay) => {
    const begin = older.begin()
    const seen = await call('seeReplies', where)
    if (seen.ok) await begin(newestFirst(seen.data), mayStay)
    return seen
  }, everyMs)

  const oldestFirst = () => [...older.now().items].reverse()

  const allOf = (now: Reply[]): Shown => ({
    ...{ lines: now.map(lineOf), isSomebodyNew: false, hasEarlier: false },
    ...{ isAll: older.now().more === 'none', from: now[0]?.at ?? '' },
  })

  /** What they have before them isn't new any more. If that doesn't arrive, it is only new once more. */
  function shows(now: Reply[]): void {
    shown.set(allOf(now))
    if (now.length > 0) void call('markSeen', { what: to })
  }

  function putInPlace(): void {
    if (page.now().show !== 'ready') return
    const now = oldestFirst()
    const before = shown.now()
    if (!before) {
      shows(now)
      return
    }
    const there = new Map(now.map((reply) => [reply.id, reply]))
    const lines = before.lines.map(({ id }): ReplyLine => {
      const reply = there.get(id)
      return reply ? lineOf(reply) : { id, reply: null, by: theirDoing.get(id) ?? null }
    })
    const known = new Set(lines.map(({ id }) => id))
    const first = now.findIndex(({ id }) => known.has(id))
    // When one goes, an older one moves up into what is loaded. That one is there on asking, and isn't new.
    const earlier = before.isAll ? [] : now.filter(({ id, at }, n) => !known.has(id) && (n < first || at < before.from))
    const asked = asksForOlder ? earlier : []
    shown.set({
      lines: [...asked.map(lineOf), ...lines],
      isSomebodyNew: now.some((reply) => !known.has(reply.id) && !earlier.includes(reply)),
      hasEarlier: earlier.length > asked.length,
      isAll: earlier.length === asked.length && older.now().more === 'none',
      from: asked[0]?.at ?? before.from,
    })
  }
  page.watch(putInPlace)

  const state = madeOf([page, shown, older, did], (): PageState<RepliesPage> => {
    const now = page.now()
    const seen = shown.now()
    if (now.show !== 'ready') return now
    if (!seen) return { show: 'loading' }
    const { more } = older.now()
    const { lines, isSomebodyNew, hasEarlier } = seen
    const data = { lines, isSomebodyNew, more: more === 'none' && hasEarlier ? 'there' : more, ...did.now() }
    return { show: 'ready', data }
  })

  function goes(id: PostId, by: 'deleted' | 'taken_out'): void {
    theirDoing.set(id, by)
    const seen = shown.now()
    if (seen) shown.set({ ...seen, lines: seen.lines.map((one) => (one.id === id ? { id, reply: null, by } : one)) })
    void page.open()
  }

  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close, kept: page.kept },
    async more() {
      asksForOlder = true
      await older.more()
      putInPlace()
      asksForOlder = false
    },
    showNew() {
      shows(oldestFirst())
    },
    async remove(postId) {
      if (did.now().doing === 'working') return false
      did.set({ doing: 'working', trouble: null })
      const gone = await call('deletePost', { postId })
      // Somebody else, or another phone of theirs, was faster.
      const isGone = gone.ok || gone.error === 'not_found'
      did.set({
        doing: 'nothing',
        trouble: isGone ? null : { of: postId, why: TROUBLE[gone.error] ?? 'failed' },
      })
      if (isGone) goes(postId, 'deleted')
      return isGone
    },
    tookOut(id) {
      goes(id, 'taken_out')
    },
  }
}

/** As `createOlder` has them. */
const newestFirst = ({ items, next }: { items: Reply[]; next: string | null }) => ({
  items: [...items].reverse(),
  next,
})
