import type { Circle, Happened, MediaId, Member, Memory, MemoryId, Profile, Put, Thing } from '@anvaya/shared'
import { Title } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { PutFile } from '../recording/outbox'
import { createFilesUp } from './files-up'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import type { Kept } from './looking'
import { createPage } from './page'
import type { PageState, Refused } from './page'
import { postTrouble } from './post-trouble'
import type { PostTrouble } from './post-trouble'
import { MOST_FILES, pick } from './posting-state'
import type { Picked } from './posting-state'
import { hasBeen } from './still-to-come'
import { whoHasMemory } from './timeline'
import { together } from './together'

/** Nothing changed then, and all they typed is still there. At `look_again` they see it as it is by now. */
export type MemoryTrouble = PostTrouble | 'left_circle' | 'look_again'

export interface ChangingMemory {
  me: Profile
  /** Of all their circles, for `nameIn`. */
  members: Member[]
  memory: Memory
  title: string
  words: string
  happened: Happened | null
  /** What stays in it. */
  things: Thing[]
  /** They took something out. A file goes for good with that, once it is saved. */
  hasRemoved: boolean
  /** Pictures and films that come into it. */
  files: Picked[]
  /** Who has it now. Say it before they save. `circles` are those that they are still in. */
  who: { is: ReturnType<typeof whoHasMemory>; circles: string[] }
  isChanged: boolean
  saving: boolean
  trouble: MemoryTrouble | null
}

export interface ChangingMemoryFlow extends Flow<PageState<ChangingMemory>> {
  open: () => Promise<void>
  close: () => void
  call: (title: string) => void
  write: (words: string) => void
  happenedIn: (happened: Happened | null) => void
  /** Pictures and films. */
  add: (files: Iterable<File>) => void
  remove: (key: string) => void
  /** Something that is in it. What it was made of stays where it is, but for a file of its own. */
  takeOut: (id: string) => void
  /** Says whether it worked. Then go to its own page. */
  save: () => Promise<boolean>
  kept: Kept
}

/** Only what they touched. The rest stays as it is by now, also when they changed that on another phone. */
interface Edits {
  title?: string
  words?: string
  happened?: Happened | null
  out: string[]
  files: Picked[]
}
const UNTOUCHED: Edits = { out: [], files: [] }

export const asPut = ({ kind, id }: Pick<Thing, 'kind' | 'id'>) => ({ kind, id }) as Put

/** Changing a memory of one's own: its title, its words, when it was, and what is in it. */
export function createChangingMemory(needs: { call: Call; put: PutFile; memoryId: MemoryId }): ChangingMemoryFlow {
  const { call, put, memoryId } = needs
  const filesUp = createFilesUp(call, put)
  const edits = hold<Edits>(UNTOUCHED)
  const did = hold<Pick<ChangingMemory, 'saving' | 'trouble'>>({ saving: false, trouble: null })
  /** Which file each became. After a lost answer it may be in the memory already. */
  const arrived = new Map<string, MediaId>()
  const page = createPage(async () => {
    const all = await together(call('seeProfile', {}), call('seeCircles', {}), call('seeMemory', { memoryId }))
    if (!all.ok) return all
    const [me, { items: circles }, memory] = all.data
    // Nobody else can change it, so for them there is nothing here.
    if (memory.changedAt === null) return { ok: false, error: 'not_found' } as const
    return { ok: true, data: { me, circles, memory } } as const
  })

  const isNotIn = ({ things }: Memory, { key }: Picked) => !things.some(({ id }) => id === arrived.get(key))

  function pageOf({ me, circles, memory }: { me: Profile; circles: Circle[]; memory: Memory }): ChangingMemory {
    const { title, words, happened, out, files } = edits.now()
    const toCome = files.filter((file) => isNotIn(memory, file))
    const things = memory.things.filter(({ id }) => !out.includes(id))
    const next = {
      title: title ?? memory.title,
      words: words ?? memory.text ?? '',
      happened: happened === undefined ? memory.happened : happened,
    }
    const hasRemoved = things.length < memory.things.length
    return {
      ...{ me, memory, ...next, things, files: toCome, hasRemoved },
      members: circles.flatMap(({ members }) => members),
      who: {
        is: whoHasMemory(memory),
        circles: circles.filter(({ id }) => memory.circles?.includes(id)).map(({ name }) => name),
      },
      isChanged:
        hasRemoved ||
        toCome.length > 0 ||
        next.title !== memory.title ||
        next.words !== (memory.text ?? '') ||
        JSON.stringify(next.happened) !== JSON.stringify(memory.happened),
      ...did.now(),
    }
  }
  const state = madeOf([page, edits, did], (): PageState<ChangingMemory> => {
    const seen = page.now()
    return seen.show === 'ready' ? { show: 'ready', data: pageOf(seen.data) } : seen
  })
  const change = (some: Partial<Edits>) => {
    if (!did.now().saving) edits.set({ ...edits.now(), ...some })
  }

  /** What is in it by now: something may have come back into it that they couldn't open before, and must not go. */
  async function staysIn({ memory, things }: ChangingMemory): Promise<Result<Thing[]>> {
    const { out } = edits.now()
    const seen = await call('seeMemory', { memoryId })
    if (!seen.ok) return seen
    // Changed on another phone: the backend says so.
    if (seen.data.changedAt !== memory.changedAt) return { ok: true, data: things }
    return { ok: true, data: seen.data.things.filter(({ id }) => !out.includes(id)) }
  }

  async function send(page: ChangingMemory): Promise<Result<unknown>> {
    const { memory, title, words, happened, files, hasRemoved } = page
    const sent = await filesUp.send(
      files.map(({ kind, file }) => ({ kind, file, contentType: file.type })),
      'memory',
    )
    if (!sent.ok) return sent
    sent.data.forEach((id, n) => {
      const file = files[n]
      if (file) arrived.set(file.key, id)
    })
    const added = sent.data.map((id) => ({ kind: 'media', id }) as const)
    // Left out unless that changed, so a new title never touches it. Asked last, because files take their time.
    const isOther = hasRemoved || added.length > 0
    const stays = isOther ? await staysIn(page) : null
    if (stays?.ok === false) return stays
    const inside = stays && { things: [...stays.data.map(asPut), ...added] }
    const changed = { title: title.trim(), text: words.trim() || null, happened, changedAt: memory.changedAt ?? '' }
    return call('changeMemory', { memoryId, ...changed, ...inside })
  }

  async function refused(error: Refused): Promise<void> {
    // Something in it, or a file, may have been cleared meanwhile. Then they see what is there by now.
    const isOld = error === 'look_again' || error === 'invalid_request'
    if (error === 'invalid_request') filesUp.forget()
    if (isOld || error === 'not_found') await page.open()
    const trouble = isOld ? 'look_again' : error === 'left_circle' ? error : postTrouble(error)
    did.set({ saving: false, trouble })
  }

  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    // What others wrote is in it, so it may be covered. What they typed is in `edits`, and there again afterwards.
    kept: page.kept,
    call(title) {
      change({ title })
    },
    write(words) {
      change({ words })
    },
    happenedIn(happened) {
      change({ happened })
    },
    add(some) {
      const { files } = edits.now()
      const picked = [...some].map((file) => pick(file, 'picture'))
      const usable = picked.filter((one) => one !== null)
      change({ files: [...files, ...usable].slice(0, MOST_FILES) })
      did.set({ ...did.now(), trouble: usable.length < picked.length ? 'file_refused' : null })
    },
    remove(key) {
      change({ files: edits.now().files.filter((one) => one.key !== key) })
    },
    takeOut(id) {
      change({ out: [...edits.now().out, id] })
    },
    async save() {
      const seen = state.now()
      if (seen.show !== 'ready' || !mayBeSaved(seen.data)) return false
      did.set({ saving: true, trouble: null })
      const saved = await send(seen.data)
      if (!saved.ok) {
        await refused(saved.error)
        return false
      }
      edits.set(UNTOUCHED)
      did.set({ saving: false, trouble: null })
      return true
    },
  }
}

export const mayBeSaved = ({ title, happened, isChanged, saving }: ChangingMemory) =>
  isChanged && !saving && Title.safeParse(title).success && hasBeen(happened)
