import type { Check, Entry, Member, MemoryCard, Post } from '@anvaya/shared'
import type { Call } from '../api/client'
import { createFinding } from './finding'
import type { Found, Search } from './finding'
import { madeOf } from './held'
import type { Flow } from './held'
import { asList } from './looking'
import type { KeptList } from './looking'
import type { TimelineShown } from './older'
import { createPage } from './page'
import type { PageState } from './page'
import { together } from './together'

export interface TimelinePage extends TimelineShown, Found {
  /** Of all their circles, for `nameIn`. */
  members: Member[]
}

export interface TimelineFlow extends Flow<PageState<TimelinePage>> {
  open: () => Promise<void>
  close: () => void
  more: () => Promise<void>
  /** Shows only those days, or everything in another order. */
  find: (search: Search) => Promise<void>
  kept: KeptList
}

interface TimelineNeeds {
  call: Call
  everyMs: number
  /** Only what stands in their Just me. */
  justMe?: true
}

/** Somebody's own timeline, across all their circles, with what they keep for themselves. */
export function createTimeline({ call, everyMs, justMe }: TimelineNeeds): TimelineFlow {
  const finding = createFinding((asked) => call('seeTimeline', { ...asked, ...(justMe && { justMe }) }))

  const load = (mayStay: () => boolean) =>
    finding.load(mayStay, async (days) => {
      const all = await together(...[call('seeProfile', {}), call('seeCircles', {}), days])
      if (!all.ok) return all
      const [me, circles, first] = all.data
      return { ok: true, data: { first, rest: { me, members: circles.items.flatMap(({ members }) => members) } } }
    })

  const page = createPage(load, everyMs)
  const state = madeOf([page, finding], (): PageState<TimelinePage> => {
    const now = page.now()
    return now.show === 'ready' ? { show: 'ready', data: { ...now.data, ...finding.now() } } : now
  })

  return {
    ...{ now: state.now, watch: state.watch, close: page.close, kept: asList(page.kept), more: finding.more },
    open() {
      finding.lookAgain()
      return page.open()
    },
    find(wanted) {
      finding.lookFor(wanted)
      return page.open()
    },
  }
}

/**
 * Who has it. `only_me`: they never shared it. `not_yet`: they did, and nobody else sees it so far, because it is being
 * checked or waits before it opens.
 */
export function whoHas({ private: isPrivate, post, letter, memory }: Entry): 'only_me' | 'not_yet' | 'shared' {
  if (isPrivate) return 'only_me'
  const isClosed = letter ? letter.opensAt !== undefined : isClosedEverywhere(post ?? memory)
  return isClosed || isUnchecked(post ?? letter ?? memory) ? 'not_yet' : 'shared'
}

/** The same of a memory of one's own, on its page. */
export const whoHasMemory = (memory: MemoryCard) => {
  if (memory.circles === null || memory.circles.length === 0) return 'only_me'
  return isClosedEverywhere(memory) || isUnchecked(memory) ? 'not_yet' : 'shared'
}

const isUnchecked = (one: { check?: Check | undefined } | null) =>
  one?.check !== undefined && one.check.status !== 'fine'

/** Only its author is told where it is shared. */
function isClosedEverywhere(mine: Post | MemoryCard | null): boolean {
  const { circles, waits = [] } = mine ?? {}
  return waits.length > 0 && waits.length === circles?.length
}
