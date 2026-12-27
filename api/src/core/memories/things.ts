import type { CircleId, MediaId, MemoryId, PersonId, Put } from '@anvaya/shared'
import { mayHear } from '../../access/hearing'
import { hasLanded, maySeeLetter } from '../../access/seeing-letters'
import { maySeeThing } from '../../access/seeing-memories'
import { maySeePost } from '../../access/seeing-posts'
import type { DatabasePort } from '../../integrations/ports'
import type { MediaDoor } from '../media'

export type MediaNeeds = Pick<MediaDoor, 'hold' | 'areFree' | 'drop' | 'emptyTrash'>

const idsOf = <Kind extends Put['kind']>(things: Put[], kind: Kind) =>
  things.flatMap((thing) => (thing.kind === kind ? [thing.id as Extract<Put, { kind: Kind }>['id']] : []))

/**
 * Whether their owner may put all of these, files apart, in a memory. Until the transaction ends, none of them can be
 * deleted. They are held in the order in which a closing account lets go of them, so the two can't wait for each other.
 */
export async function mayPut(tx: DatabasePort, owner: PersonId, things: Put[], now: Date): Promise<boolean> {
  const [turns, posts, letters] = [idsOf(things, 'turn'), idsOf(things, 'post'), idsOf(things, 'letter')]
  await holdAll(tx, things)
  // A letter that nobody has yet can still be taken back, so its sender has to wait too.
  const found = await tx.query(
    `select turn.id from turn join thread on thread.id = turn.thread_id
      where turn.id = any($2::uuid[]) and ${mayHear('$1')}
     union all
     select post.id from post where post.id = any($3::uuid[]) and ${maySeePost('$1')}
     union all
     select letter.id from letter where letter.id = any($4::uuid[]) and ${maySeeLetter('$1', '$5')}
        and exists (select 1 from letter_delivery where letter_id = letter.id and ${hasLanded('letter_delivery', '$5')})`,
    [owner, turns, posts, letters, now.toISOString()],
  )
  return found.length === turns.length + posts.length + letters.length
}

/**
 * Where these are, and all that is in this memory already, also when its owner has left there. Whoever takes one of them
 * away stands alone in line for that circle, and whoever keeps it stands there beside others.
 */
export async function homesOfThings(tx: DatabasePort, things: Put[], memoryId?: MemoryId): Promise<CircleId[]> {
  const [turns, posts, letters] = [idsOf(things, 'turn'), idsOf(things, 'post'), idsOf(things, 'letter')]
  const homes = await tx.query<{ id: CircleId }>(
    `with put as (select turn_id, post_id, letter_id from memory_thing where memory_id = $4)
     select circle_id as id from post_circle where post_id = any($2::uuid[]) or post_id in (select post_id from put)
     union select circle_id from thread where id in (
       select thread_id from turn where id = any($1::uuid[]) or id in (select turn_id from put))
     union select circle_id from letter where id = any($3::uuid[]) or id in (select letter_id from put)`,
    [turns, posts, letters, memoryId ?? null],
  )
  return homes.map(({ id }) => id)
}

async function holdAll(tx: DatabasePort, things: Put[]): Promise<void> {
  const [turns, posts, letters] = [idsOf(things, 'turn'), idsOf(things, 'post'), idsOf(things, 'letter')]
  await tx.query('select 1 from turn where id = any($1::uuid[]) order by id for key share', [turns])
  await tx.query('select 1 from post where id = any($1::uuid[]) order by id for key share', [posts])
  await tx.query('select 1 from letter where id = any($1::uuid[]) order by id for key share', [letters])
}

interface Changing {
  owner: PersonId
  memoryId: MemoryId
  /** What is in it from now on. Without it, everything stays. */
  things: Put[] | undefined
  now: Date
}

/**
 * With what its owner can't open just now, such as a story that is hidden in its circle. They can't have meant to take
 * that out, so it stays behind whatever it came after. No answer says so. Everything is held first, as in `mayPut`.
 */
export async function withUnseen(tx: DatabasePort, changing: Changing): Promise<Put[]> {
  const { things } = changing
  await holdAll(tx, [...(things ?? []), ...(await thingsIn(tx, changing))])
  // Asked again, because one may have been deleted before we held it.
  const before = await thingsIn(tx, changing)
  if (!things) return before
  const all = [...things]
  const placeOf = (id: string | undefined) => all.findIndex((one) => one.id === id)
  let last: string | undefined
  for (const one of before) {
    if (!one.isSeen && placeOf(one.id) < 0) all.splice(placeOf(last) + 1, 0, one)
    if (placeOf(one.id) >= 0) last = one.id
  }
  return all
}

const thingsIn = (tx: DatabasePort, { owner, memoryId, now }: Changing) =>
  tx.query<Put & { isSeen: boolean }>(
    `select case when memory_thing.post_id is not null then 'post' when memory_thing.turn_id is not null then 'turn'
                 when memory_thing.letter_id is not null then 'letter' else 'media' end as kind,
            coalesce(memory_thing.post_id, memory_thing.turn_id, memory_thing.letter_id, memory_thing.media_id) as id,
            coalesce(${maySeeThing('$2', '$3')}, false) as "isSeen"
       from memory_thing
       left join post on post.id = memory_thing.post_id
       left join turn on turn.id = memory_thing.turn_id
       left join thread on thread.id = turn.thread_id
       left join letter on letter.id = memory_thing.letter_id
      where memory_thing.memory_id = $1
      order by memory_thing.place`,
    [memoryId, owner, now.toISOString()],
  )

/**
 * Whether these are its owner's own files, and in no other place. Gives back those that would be left out, or null.
 * The files are held before the rows that name them, as when somebody deletes a file.
 */
export async function filesLeftOut(
  tx: DatabasePort,
  media: MediaNeeds,
  { owner, memoryId, things }: { owner: PersonId; memoryId: MemoryId | null; things: Put[] },
): Promise<MediaId[] | null> {
  const wanted = idsOf(things, 'media')
  await media.hold(tx, [...wanted, ...(await filesOf(tx, memoryId))])
  // Asked again, because one may have been deleted before we held it.
  const before = await filesOf(tx, memoryId)
  const added = wanted.filter((id) => !before.includes(id))
  if (new Set(wanted).size !== wanted.length || !(await media.areFree(tx, owner, added))) return null
  return before.filter((id) => !wanted.includes(id))
}

export async function filesOf(tx: DatabasePort, memoryId: MemoryId | null): Promise<MediaId[]> {
  const files = await tx.query<{ id: MediaId }>(
    'select media_id as id from memory_thing where memory_id = $1 and media_id is not null order by media_id',
    [memoryId],
  )
  return files.map(({ id }) => id)
}

/** Instead of whatever was in it. */
export async function putIn(tx: DatabasePort, memoryId: MemoryId, things: Put[]): Promise<void> {
  await tx.query('delete from memory_thing where memory_id = $1', [memoryId])
  await tx.query(
    `insert into memory_thing (memory_id, place, post_id, turn_id, letter_id, media_id)
     select $1, place - 1, case when kind = 'post' then id end, case when kind = 'turn' then id end,
            case when kind = 'letter' then id end, case when kind = 'media' then id end
       from unnest($2::text[], $3::uuid[]) with ordinality as chosen (kind, id, place)`,
    [memoryId, things.map(({ kind }) => kind), things.map(({ id }) => id)],
  )
}
