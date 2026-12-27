import type { Circle, MemoryCard, MemoryId } from '@anvaya/shared'
import { Title } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { asPut } from './changing-memory'
import type { MemoryTrouble } from './changing-memory'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import type { Kept } from './looking'
import { createPage } from './page'
import type { PageState, Refused } from './page'
import { postTrouble } from './post-trouble'
import { newSendId } from './sharing'
import { whoHasMemory } from './timeline'
import { together } from './together'

/** What others said or shared goes in as it is, and stays theirs. Nobody new ever sees it because of that. */
export type CanBePutIn = Parameters<typeof asPut>[0] & { kind: 'post' | 'turn' | 'letter' }

export interface OwnMemory {
  id: MemoryId
  title: string
  /** Who has it now. */
  who: { is: ReturnType<typeof whoHasMemory>; circles: string[] }
}
export interface PuttingInPage {
  /** Their own, the last one made first. */
  memories: OwnMemory[]
  /** Of a new one. */
  title: string
  doing: 'nothing' | 'working'
  trouble: MemoryTrouble | null
  /** Where it is now. */
  isIn: { id: MemoryId; title: string } | null
}
export interface PuttingInFlow extends Flow<PageState<PuttingInPage>> {
  open: () => Promise<void>
  close: () => void
  into: (memoryId: MemoryId) => Promise<void>
  call: (title: string) => void
  /** A new one, for themselves alone. */
  asNew: () => Promise<void>
  kept: Kept
}

const PAGE = 50
/** Far more than anybody looks through on a phone. */
const MOST_PAGES = 10

async function allMemories(call: Call): Promise<Result<MemoryCard[]>> {
  const memories: MemoryCard[] = []
  let before: string | undefined
  for (let n = 0; n < MOST_PAGES; n += 1) {
    const page = await call('seeMemories', { limit: PAGE, ...(before !== undefined && { before }) })
    if (!page.ok) return page
    memories.push(...page.data.items)
    if (page.data.next === null) break
    before = page.data.next
  }
  return { ok: true, data: memories }
}

const asOwn = (memory: MemoryCard, circles: Circle[]): OwnMemory => ({
  ...{ id: memory.id, title: memory.title },
  who: {
    is: whoHasMemory(memory),
    circles: circles.filter(({ id }) => memory.circles?.includes(id)).map(({ name }) => name),
  },
})

/** "Put it into a memory", for a story, a post or a letter: into one of their own, or a new one. */
export function createPuttingIn(call: Call, what: CanBePutIn): PuttingInFlow {
  const sendId = newSendId()
  const did = hold<Omit<PuttingInPage, 'memories'>>({ title: '', doing: 'nothing', trouble: null, isIn: null })
  const page = createPage(async () => {
    const all = await together(allMemories(call), call('seeCircles', {}))
    if (!all.ok) return all
    const [memories, { items: circles }] = all.data
    return { ok: true, data: memories.map((one) => asOwn(one, circles)) } as const
  })
  const state = madeOf([page, did], (): PageState<PuttingInPage> => {
    const seen = page.now()
    return seen.show === 'ready' ? { show: 'ready', data: { memories: seen.data, ...did.now() } } : seen
  })

  /** Beside everything that is in it. When it changed at the same moment on another phone, once more. */
  async function add(memoryId: MemoryId, mayTryAgain = true): Promise<Result<unknown>> {
    const seen = await call('seeMemory', { memoryId })
    if (!seen.ok) return seen
    const { title, text, happened, things, changedAt } = seen.data
    if (changedAt === null) return { ok: false, error: 'not_found' }
    if (things.some(({ id }) => id === what.id)) return { ok: true, data: null }
    const all = [...things, what].map(asPut)
    const changed = await call('changeMemory', { memoryId, title, text, happened, things: all, changedAt })
    return !changed.ok && changed.error === 'look_again' && mayTryAgain ? add(memoryId, false) : changed
  }

  const because = (error: Refused): MemoryTrouble =>
    error === 'left_circle' || error === 'look_again' ? error : postTrouble(error)

  async function does(title: string, put: () => Promise<Result<MemoryId>>): Promise<void> {
    if (did.now().doing === 'working' || did.now().isIn) return
    did.set({ ...did.now(), doing: 'working', trouble: null })
    const done = await put()
    if (!done.ok && done.error === 'not_found') await page.open()
    did.set({
      ...did.now(),
      doing: 'nothing',
      ...(done.ok ? { isIn: { id: done.data, title } } : { trouble: because(done.error) }),
    })
  }

  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close },
    // They may be typing, and all of it is their own.
    kept: {
      ...page.kept,
      look() {
        page.kept.look(false)
      },
      cover: () => undefined,
    },
    async into(memoryId) {
      const seen = page.now()
      const memory = seen.show === 'ready' ? seen.data.find(({ id }) => id === memoryId) : undefined
      if (!memory) return
      await does(memory.title, async () => {
        const added = await add(memoryId)
        return added.ok ? { ok: true, data: memoryId } : added
      })
    },
    call(title) {
      if (did.now().doing === 'nothing') did.set({ ...did.now(), title })
    },
    async asNew() {
      const title = Title.safeParse(did.now().title)
      if (!title.success) return
      await does(title.data, async () => {
        const made = await call('createMemory', {
          ...{ title: title.data, text: null, happened: null, things: [asPut(what)], circleIds: [], sendId },
        })
        return made.ok ? { ok: true, data: made.data.id } : made
      })
    },
  }
}
