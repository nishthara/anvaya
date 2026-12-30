import { isStillToCome } from '@anvaya/shared'
import type { Input, Memory, MemoryId, PersonId, Put } from '@anvaya/shared'
import { holdWhereItIsAlone } from '../../access/in-line'
import { onceOnly } from '../../access/sent-once'
import type { Sending } from '../../access/sent-once'
import { whileWatched } from '../../access/sight'
import { holdEveryPlaceOf, isLeftBehind, isStillIn, mustStillBeHere } from '../../access/still-in'
import type { DatabasePort } from '../../integrations/ports'
import { filesOfReplies, forgetFiles } from '../media'
import type { Checking } from '../safety'
import type { Waiting } from '../sharing'
import type { Trash } from '../trash'
import { CHANGED_AT, readMemory } from './reading'
import { filesLeftOut, filesOf, homesOfThings, mayPut, putIn, withUnseen } from './things'
import type { MediaNeeds } from './things'

export { readMemories } from './reading'
export { mayPut } from './things'

export interface MemoriesNeeds {
  db: DatabasePort
  media: MediaNeeds
  now: () => Date
  safety: Pick<Checking, 'mark' | 'settled'>
  waiting: Pick<Waiting, 'shareNew' | 'waitAnew'>
}

/** A later time than any before, as SQL, so that a page from before is known to be behind. */
const CHANGED_NOW = `greatest(date_trunc('milliseconds', now()), changed_at + interval '1 millisecond')`

type Refused = 'not_found' | 'invalid_request'

/** What people gather under a title, for themselves and their circles. Owns: memory, memory_thing. */
export function createMemories({ db, media, now, safety, waiting }: MemoriesNeeds) {
  async function readOwn(tx: DatabasePort, owner: PersonId, memoryId: MemoryId): Promise<Memory> {
    const memory = await readMemory(tx, owner, memoryId, now())
    if (!memory) throw new Error('A memory disappeared while being saved')
    return memory
  }

  /** As it is once it was looked at, or while it still is. */
  async function checked<No extends string>(owner: PersonId, changed: Memory | No): Promise<Memory | No> {
    if (typeof changed === 'string' || changed.circles?.length === 0) return changed
    await safety.settled({ kind: 'memory', id: changed.id })
    return (await readMemory(db, owner, changed.id, now())) ?? changed
  }

  /** With every place of its things held. While it is there, so is its owner. */
  async function toChange(tx: DatabasePort, owner: PersonId, memoryId: MemoryId, things: Put[] = []) {
    await holdEveryPlaceOf(tx, owner, await homesOfThings(tx, things, memoryId))
    const before = await hold(tx, memoryId)
    if (!before) return 'not_found'
    return (await isLeftBehind(tx, owner, { memoryId })) ? 'left_circle' : before
  }

  return {
    see: (viewer: PersonId, memoryId: MemoryId) => readMemory(db, viewer, memoryId, now()),

    /** Nothing is saved unless all of it can be, as asked. */
    async create(
      owner: PersonId,
      input: Input<'createMemory'>,
      sending?: Sending,
    ): Promise<Memory | 'invalid_request'> {
      const { happened, things, circleIds } = input
      if (happened && isStillToCome(happened)) return 'invalid_request'
      const create = async (tx: DatabasePort) => {
        await holdEveryPlaceOf(tx, owner, await homesOfThings(tx, things))
        if (!(await isStillIn(tx, owner, circleIds))) return 'invalid_request'
        await mustStillBeHere(tx, owner)
        if (!(await mayPut(tx, owner, things, now()))) return 'invalid_request'
        if (!(await filesLeftOut(tx, media, { owner, memoryId: null, things }))) return 'invalid_request'

        const [memory] = await tx.query<{ id: MemoryId }>(
          `insert into memory (owner_id, title, text, happened_year, happened_month, happened_day)
           values ($1, $2, $3, $4, $5, $6) returning id`,
          [owner, ...inColumns(input)],
        )
        if (!memory) throw new Error('An insert returned no id')
        await putIn(tx, memory.id, things)
        await waiting.shareNew(tx, { kind: 'memory', id: memory.id }, circleIds)
        await safety.mark(tx, { kind: 'memory', id: memory.id })
        return readOwn(tx, owner, memory.id)
      }
      const created = await db.transaction(onceOnly(sending, create))
      return checked(owner, created)
    },

    /**
     * Its words, and its things if they are given. A file that is left out had no other place, so it is deleted. `left_circle` while it is
     * shared with a circle its owner is no longer in, and `look_again` when it has changed since they saw it.
     */
    async change(
      owner: PersonId,
      input: Input<'changeMemory'>,
    ): Promise<Memory | Refused | 'left_circle' | 'look_again'> {
      const { memoryId, happened } = input
      if (happened && isStillToCome(happened)) return 'invalid_request'
      const outcome = await db.transaction(async (tx) => {
        const before = await toChange(tx, owner, memoryId, input.things)
        if (typeof before === 'string') return before
        if (before.changedAt !== input.changedAt) return 'look_again'
        const things = await withUnseen(tx, { owner, memoryId, things: input.things, now: now() })
        if (!(await mayPut(tx, owner, input.things ?? [], now()))) return 'invalid_request'
        const leftOut = await filesLeftOut(tx, media, { owner, memoryId, things })
        if (!leftOut) return 'invalid_request'

        const was = await writtenIn(tx, memoryId)
        await tx.query(
          `update memory set title = $2, text = $3, happened_year = $4, happened_month = $5, happened_day = $6,
                  changed_at = ${CHANGED_NOW}
            where id = $1`,
          [memoryId, ...inColumns(input)],
        )
        await putIn(tx, memoryId, things)
        for (const id of leftOut) await media.drop(tx, id)
        if ((await writtenIn(tx, memoryId)) !== was) await waiting.waitAnew(tx, { kind: 'memory', id: memoryId })
        await safety.mark(tx, { kind: 'memory', id: memoryId })
        return readOwn(tx, owner, memoryId)
      })
      media.emptyTrash()
      return checked(owner, outcome)
    },

    /** Only its title. The same one again changes nothing. It is only another try where nobody could look at it. */
    async rename(
      owner: PersonId,
      { memoryId, title }: Input<'renameMemory'>,
    ): Promise<Memory | 'not_found' | 'left_circle'> {
      const outcome = await db.transaction(async (tx) => {
        const before = await toChange(tx, owner, memoryId)
        if (typeof before === 'string') return before
        const renamed = await tx.query(
          `update memory set title = $2, changed_at = ${CHANGED_NOW} where id = $1 and title <> $2 returning 1`,
          [memoryId, title],
        )
        if (renamed.length > 0) await waiting.waitAnew(tx, { kind: 'memory', id: memoryId })
        await safety.mark(tx, { kind: 'memory', id: memoryId })
        return readOwn(tx, owner, memoryId)
      })
      return checked(owner, outcome)
    },

    /** Its own files go with it, and what others said under it. Everything else in it stays where it was. False when it was already deleted. */
    async remove(memoryId: MemoryId): Promise<boolean> {
      const removed = await db.transaction(async (tx) => {
        await holdWhereItIsAlone(tx, 'memory', memoryId)
        if (!(await hold(tx, memoryId))) return false
        await media.hold(tx, await filesOf(tx, memoryId))
        const files = await filesOf(tx, memoryId)
        const theirs = await filesOfReplies(tx, { memoryId })
        await whileWatched(tx, [{ kind: 'memory', id: memoryId }], () =>
          tx.query('delete from memory where id = $1', [memoryId]),
        )
        for (const id of [...files, ...theirs]) await media.drop(tx, id)
        return true
      })
      media.emptyTrash()
      return removed
    },
  }
}

/** The title, the text, and the year, month and day it happened. */
function inColumns({ title, text, happened }: Pick<Memory, 'title' | 'text' | 'happened'>) {
  return [title, text, happened?.year ?? null, happened?.month ?? null, happened?.day ?? null]
}

/** All that its owner put there, to tell whether it has changed. */
async function writtenIn(tx: DatabasePort, memoryId: MemoryId): Promise<string> {
  const rows = await tx.query(
    `select title, text, happened_year, happened_month, happened_day,
            (select json_agg(coalesce(post_id, turn_id, letter_id, media_id) order by place)
               from memory_thing where memory_id = memory.id) as things
       from memory where id = $1`,
    [memoryId],
  )
  return JSON.stringify(rows)
}

export type Memories = ReturnType<typeof createMemories>

/** For an account that closes. Their files are still there, and nothing uses them any more. Replies go with theirs. */
export async function forgetMemoriesOf(tx: DatabasePort, trash: Pick<Trash, 'add'>, owner: PersonId): Promise<void> {
  const theirs = await filesOfReplies(tx, { thingsOf: owner })
  await tx.query('delete from memory where owner_id = $1', [owner])
  await forgetFiles(tx, trash, theirs)
}

/** So it can't be changed or deleted halfway through. */
async function hold(tx: DatabasePort, memoryId: MemoryId): Promise<{ changedAt: string } | null> {
  const [memory] = await tx.query<{ changedAt: string }>(
    `select ${CHANGED_AT} as "changedAt" from memory where id = $1 for update`,
    [memoryId],
  )
  return memory ?? null
}
