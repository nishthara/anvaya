import type { CanBeTakenDown, CircleId } from '@anvaya/shared'
import { holdAlone } from '../../access/in-line'
import { isTurnFor } from '../../access/hearing'
import { noteWhenTheyOpen } from '../../access/opened'
import { whileWatched } from '../../access/sight'
import { isReplyFor } from '../../access/seeing-replies'
import { AS_BIG_AS, filesOf, isSameAs, MAKER } from '../../access/taken-down'
import type { DatabasePort } from '../../integrations/ports'
import { childrenOf, parentsOf } from '../admins'
import { deleteNobodys } from '../letters'
import { READY } from '../safety'
import type { Trash } from '../trash'

export type What = CanBeTakenDown
/** A letter to everyone there goes from the screens with it, but stays a letter of its sender. */
type Same = What | { kind: 'letter'; id: string }
const KINDS = ['memory', 'post'] as const
/** Memories first, as in every change of a post that is in one. */
const ALL = [...KINDS, 'letter', 'turn'] as const
const AT = {
  // All that is there is found once. A post by itself can't say so without being looked up for each.
  post: `post other join (select $1::uuid as circle_id) at on other.id = any(array(
    select post_id from post_circle where circle_id = $1 union all select id from post where reply_in = $1))`,
  memory: 'memory other join memory_circle at on at.memory_id = other.id',
  letter: 'letter other join letter at on at.id = other.id and at.to_everyone',
  turn: 'turn other join thread at on at.id = other.thread_id and other.has_files',
}

const ITS_FILES = `select media.path, media.print, ${AS_BIG_AS} as size from media where media.id in (
  ${filesOf('post', '$2')} union all ${filesOf('memory', '$2')} union all ${filesOf('turn', '$2')})`

/** Something of this was shared with yet another circle before the circles were held. Nothing has changed yet. */
class Moved extends Error {
  override readonly name = 'Moved'
}
const MOST_TRIES = 5

/** Begins anew when it has moved meanwhile. */
export async function unlessMoved<T>(db: DatabasePort, work: (tx: DatabasePort) => Promise<T>, tries = 1): Promise<T> {
  try {
    return await db.transaction(work)
  } catch (error) {
    if (!(error instanceof Moved) || tries === MOST_TRIES) throw error
    return unlessMoved(db, work, tries + 1)
  }
}

/**
 * This circle and every other where this or anything like it is, all in one order. So whoever takes down, shares or joins
 * there waits for each other, and nobody the other way round. `also` are circles that are asked for later on. Returns the others that are in it, which aren't held yet.
 */
export async function holdCirclesOf(
  tx: DatabasePort,
  circleId: CircleId,
  what: What,
  also: readonly CircleId[] = [],
): Promise<Same[]> {
  const before = await circlesOf(tx, [what, ...(await sameThings(tx, circleId, what))])
  const circles = [circleId, ...also, ...before]
  await holdAlone(tx, circles)
  const others = await sameThings(tx, circleId, what)
  const now = await circlesOf(tx, [what, ...others])
  if (now.some((id) => !circles.includes(id))) throw new Moved()
  return others
}

async function circlesOf(tx: DatabasePort, things: readonly Same[]): Promise<CircleId[]> {
  const circles = await tx.query<{ id: CircleId }>(
    `select circle_id as id from post_circle where post_id = any($1::uuid[])
     union select reply_in from post where id = any($1::uuid[]) and reply_in is not null
     union select circle_id from memory_circle where memory_id = any($1::uuid[])
     union select circle_id from thread join turn on turn.thread_id = thread.id where turn.id = any($1::uuid[])`,
    [things.map(({ id }) => id)],
  )
  return circles.map(({ id }) => id)
}

/** For a reply, what it is one to. Without a file, it is the same as another one only there. */
const stoodUnder = (kind: Same['kind'], id: string) =>
  kind === 'post'
    ? `(select coalesce(under_post, under_memory, under_letter) from post one where one.id = ${id})`
    : 'null::uuid'

/** What else its author has there with one of the same files, or with the same words when it has none. */
async function sameThings(tx: DatabasePort, circleId: CircleId, what: What): Promise<Same[]> {
  const of = (kind: Same['kind']) => `
    select '${kind}' as kind, other.id from ${AT[kind]}
     where at.circle_id = $1 and other.id <> $2
       and other.${MAKER[kind]} = (select ${MAKER[what.kind]} from ${what.kind} where id = $2)
       and case when exists (select 1 from same) then exists (
             select 1 from (select media.path, media.print, ${AS_BIG_AS} as size from media
                             where media.id in (${filesOf(kind, 'other.id')})) its
               join same on same.path = its.path or same.print = its.print or same.size = its.size)
           else exists (select 1 from safety_check said join safety_check mine on mine.content = said.content
                         where said.${kind}_id = other.id and mine.${what.kind}_id = $2 and mine.content <> '')
                    and ${stoodUnder(kind, 'other.id')} is not distinct from ${stoodUnder(what.kind, '$2')} end`
  return tx.query<Same>(`with same as materialized (${ITS_FILES}) ${ALL.map(of).join(' union all ')}`, [
    circleId,
    what.id,
  ])
}

/** Beside its own, no more than somebody can wait for. */
const MOST_BESIDE = 10
/**
 * All of its files that have no fingerprint yet, and those of whatever else its author has there for others to see that
 * are exactly as big, the picture beside their name first. Only files as big as each other can be the same. What is there
 * is looked up once, not again for every file.
 */
export async function unknownThere(tx: DatabasePort, circleId: CircleId, what: What): Promise<string[]> {
  const beside = (kind: Same['kind']) => `
    select its.id from ${AT[kind]} join safety_check said on said.${kind}_id = other.id and said.status = 'fine'
      cross join lateral (${filesOf(kind, 'other.id')}) its (id)
     where at.circle_id = $1 and other.${MAKER[kind]} = (select ${MAKER[what.kind]} from ${what.kind} where id = $2)`
  const unknown = await tx.query<{ path: string }>(
    `with its as (select id, bytes from media where id in (${filesOf(what.kind, '$2')})),
          face as (select picture_id as id from person
                    where id = (select ${MAKER[what.kind]} from ${what.kind} where id = $2) and picture_id is not null),
          beside as materialized (${ALL.map(beside).join(' union all ')})
     select path from media where print is null and ${READY} and id in (select id from its)
     union all
     (select path from media where print is null and ${READY} and id not in (select id from its)
         and bytes in (select bytes from its)
         and id in (select id from face union all select id from beside)
       order by id in (select id from face) desc limit ${String(MOST_BESIDE)})`,
    [circleId, what.id],
  )
  return unknown.map(({ path }) => path)
}

/** A turn comes after its thread, as everywhere. */
export async function holdAll(tx: DatabasePort, things: readonly Same[]): Promise<void> {
  for (const kind of ALL) {
    const ids = things.filter((one) => one.kind === kind).map(({ id }) => id)
    if (kind === 'turn') {
      await tx.query(
        `select 1 from thread where id in (select thread_id from turn where id = any($1::uuid[])) order by id for no key update`,
        [ids],
      )
    }
    await tx.query(`select 1 from ${kind} where id = any($1::uuid[]) order by id for no key update`, [ids])
  }
}

/**
 * Out of this circle, and out of every open screen there. Everything must be held. A reply or a turn has no other place, so it
 * stays where it is, and is hidden for as long as it is down.
 */
export async function takeAway(
  tx: DatabasePort,
  circleId: CircleId,
  things: readonly Same[],
  change: () => Promise<unknown>,
): Promise<void> {
  const idsOf = (of: Same['kind']) => things.filter(({ kind }) => kind === of).map(({ id }) => id)
  const goes = async () => {
    await change()
    for (const kind of KINDS) {
      await tx.query(`delete from ${kind}_circle where ${kind}_id = any($1::uuid[]) and circle_id = $2`, [
        idsOf(kind),
        circleId,
      ])
    }
  }
  await whileWatched(tx, things, goes, { outOf: circleId })
  for (const kind of KINDS) await noteWhenTheyOpen(tx, kind, idsOf(kind))
}

/**
 * What was sent there since, and nobody could see, so that a yes shows nothing by itself. Comes before the yes. A reply
 * or a turn has no other place, so it is kept and waits for a yes of its own.
 */
export async function forgetHidden(
  tx: DatabasePort,
  trash: Pick<Trash, 'add'>,
  takenDownId: string,
  now: Date,
): Promise<void> {
  await keepRepliesDown(tx, takenDownId, now)
  await keepTurnsDown(tx, takenDownId)
  for (const kind of KINDS) {
    await tx.query(
      `delete from ${kind}_circle at using taken_down down, ${kind} hidden
        where down.id = $1 and down.lifted_at is null and at.circle_id = down.circle_id and hidden.id = at.${kind}_id
          and hidden.${MAKER[kind]} = down.author_id and ${isSameAs('down', kind, 'hidden.id')}`,
      [takenDownId],
    )
  }
  // A letter that was opened already is gone for its readers, and one on its way never lands.
  const letters = await tx.query<{ id: string }>(
    `select letter.id from letter join taken_down down on down.id = $1 and down.lifted_at is null and letter.circle_id = down.circle_id
      where letter.to_everyone and letter.from_id = down.author_id and ${isSameAs('down', 'letter', 'letter.id')}
      order by letter.id for update of letter`,
    [takenDownId],
  )
  const ids = letters.map(({ id }) => id)
  await tx.query(
    `update letter_delivery set stopped_at = case when told_at is null and removed_at is null then now() end,
            removed_at = case when told_at is not null then coalesce(removed_at, now()) else removed_at end
      where letter_id = any($1::uuid[]) and stopped_at is null`,
    [ids],
  )
  await deleteNobodys(tx, trash, ids)
}

/**
 * Replies with one of the same files that weren't there for all to see when this was taken down. Each is down by itself
 * from now on, and whoever took this down finds it in their list, if they would find the reply. Only this one: it names
 * no file, so it matches nothing else. In place of a print stands what it was the same as, which is how the list knows it,
 * see `WAITS_BY_ITSELF`. The minute is for a look that ended while somebody took it down.
 */
const keepRepliesDown = (tx: DatabasePort, takenDownId: string, now: Date) =>
  tx.query(
    `insert into taken_down (circle_id, author_id, by_id, guardian_ids, kind, thing_id, content, paths, prints, is_for_child, stood_under)
     select lifting.circle_id, lifting.author_id, case when ${isReplyFor('lifting.by_id', '$2')} then lifting.by_id end,
            array(select unnest(lifting.guardian_ids) union ${parentsOf(childrenOf('one.reply'))}),
            'post', post.id, said.content, '{}', array[lifting.thing_id::text], lifting.is_for_child,
            coalesce(post.under_post, post.under_memory, post.under_letter)
       from taken_down lifting
       join post on post.reply_in = lifting.circle_id and post.author_id = lifting.author_id and post.id <> lifting.thing_id
       join safety_check said on said.post_id = post.id
       cross join lateral (select post.id as reply) one
      where lifting.id = $1 and lifting.lifted_at is null and cardinality(lifting.paths) > 0 and ${isSameAs('lifting', 'post', 'post.id')}
        and (said.opened_at <= lifting.taken_at - interval '1 minute' and post.reply_opens_at <= lifting.taken_at) is not true
        and not exists (select 1 from taken_down its
          where its.circle_id = lifting.circle_id and its.kind = 'post' and its.thing_id = post.id
            and (its.lifted_at is null or its.lifted_at > lifting.taken_at))
      order by post.created_at, post.id`,
    [takenDownId, now.toISOString()],
  )

/** The same for what was asked or told. */
const keepTurnsDown = (tx: DatabasePort, takenDownId: string) =>
  tx.query(
    `insert into taken_down (circle_id, author_id, by_id, guardian_ids, kind, thing_id, content, paths, prints, is_for_child)
     select lifting.circle_id, lifting.author_id, case when ${isTurnFor('lifting.by_id')} then lifting.by_id end,
            array(select unnest(lifting.guardian_ids) union ${parentsOf(childrenOf('one.told'))}),
            'turn', turn.id, said.content, '{}', array[lifting.thing_id::text], lifting.is_for_child
       from taken_down lifting
       join thread on thread.circle_id = lifting.circle_id
       join turn on turn.thread_id = thread.id and turn.author_id = lifting.author_id and turn.has_files and turn.id <> lifting.thing_id
       join safety_check said on said.turn_id = turn.id
       cross join lateral (select turn.id as told) one
      where lifting.id = $1 and lifting.lifted_at is null and cardinality(lifting.paths) > 0 and ${isSameAs('lifting', 'turn', 'turn.id')}
        and (said.opened_at <= lifting.taken_at - interval '1 minute'
             and coalesce(turn.opens_at, turn.created_at) <= lifting.taken_at) is not true
        and not exists (select 1 from taken_down its
          where its.circle_id = lifting.circle_id and its.kind = 'turn' and its.thing_id = turn.id
            and (its.lifted_at is null or its.lifted_at > lifting.taken_at))
      order by turn.created_at, turn.id`,
    [takenDownId],
  )
