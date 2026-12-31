import type { ChildId, CircleId, PersonId } from '@anvaya/shared'
import { isAllowedIn } from '../../access/children-here'
import { homesOf, whyNotForChild } from '../../access/own-child'
import { isStillCore } from '../../access/core-member'
import { mayHear } from '../../access/hearing'
import { tellNew } from '../../access/sight'
import { isStillIn, mustStillBeHere } from '../../access/still-in'
import { maySeeMemory } from '../../access/seeing-memories'
import { isMemoryOpenIn, isPostOpenIn, maySeePost } from '../../access/seeing-posts'
import { isReplyThere, maySeeReply } from '../../access/seeing-replies'
import { AS_BIG_AS, isSameAs } from '../../access/taken-down'
import { wholeOf } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import { childrenOf, parentsOf } from '../admins'
import { holdCheck } from '../safety'
import type { CheckHeld } from '../safety'
import { holdAll, holdCirclesOf, takeAway, unknownThere } from './there'
import type { What } from './there'

export interface Taking {
  by: PersonId
  circleId: CircleId
  what: What
  /** Which letters have landed by now, for a reply under one. */
  now: Date
}

/** It may go out, but there are files to recognise first. Nothing has changed yet. */
class NotRecognisedYet extends Error {
  override readonly name = 'NotRecognisedYet'
  constructor(readonly paths: string[]) {
    super()
  }
}

/** Then recognises them and begins anew. */
export async function onceRecognised<T>(
  recognise: (paths: string[]) => Promise<void>,
  work: (isTried: boolean) => Promise<T>,
): Promise<T> {
  try {
    return await work(false)
  } catch (error) {
    if (!(error instanceof NotRecognisedYet)) throw error
    await recognise(error.paths)
    return work(true)
  }
}

/** For whoever asks, `$3`. */
const isOpen = { post: isPostOpenIn('at', '$3'), memory: isMemoryOpenIn('at') }
const maySee = {
  post: `(${maySeePost('$3')} or ${maySeeReply('$3', '$6')})`,
  memory: maySeeMemory('$3'),
  turn: mayHear('$3'),
}
/** The same until its author changed it a moment ago. */
const wasOpen = {
  post: isPostOpenIn('at', '$3', undefined, 'before'),
  memory: isMemoryOpenIn('at', undefined, 'before'),
}
const had = {
  post: maySeePost('$3', undefined, 'before'),
  memory: maySeeMemory('$3', undefined, 'before'),
  turn: 'false',
}
const FROM = { post: 'post', memory: 'memory', turn: 'turn join thread on thread.id = turn.thread_id' }

/**
 * For a parent, because their child is there. `again` when they did it already, as when the answer got lost. Whatever is in
 * the way is `not_found`.
 */
export async function takeDownOnce(
  tx: DatabasePort,
  linkSecret: string,
  taking: Taking & { isTried: boolean },
): Promise<'taken' | 'again' | 'not_found'> {
  const { by, circleId, what } = taking
  // What has the same file goes with it, so its readers have to hear of it too.
  const others = await holdCirclesOf(tx, circleId, what, await homesOfTheirs(tx, by))
  if (!(await isThereWithTheirChild(tx, by, circleId))) return 'not_found'
  await mustStillBeHere(tx, by)
  await holdAll(tx, [what, ...others])
  const held = await holdCheck(tx, linkSecret, what)
  if (!held || held.author === by) return 'not_found'
  if (await isDownAlready(tx, taking)) return 'again'
  if (!(await isThere(tx, taking, held)) || !(await isForThem(tx, taking, held))) return 'not_found'
  await goes(tx, { ...taking, isForChild: true }, held, others)
  return 'taken'
}

/** For whoever runs the circle. To its author, it looks the same as a parent's. One that is held is `not_found`. */
export async function takeOutOnce(
  tx: DatabasePort,
  linkSecret: string,
  taking: Taking & { isTried: boolean },
): Promise<'taken' | 'not_found'> {
  const { by, circleId, what } = taking
  const others = await holdCirclesOf(tx, circleId, what)
  if (!(await isStillCore(tx, by, circleId))) return 'not_found'
  await holdAll(tx, [what, ...others])
  const held = await holdCheck(tx, linkSecret, what)
  if (!held || !(await isThere(tx, taking, held))) return 'not_found'
  await goes(tx, { ...taking, isForChild: false }, held, others)
  return 'taken'
}

async function goes(
  tx: DatabasePort,
  taking: Taking & { isForChild: boolean; isTried: boolean },
  held: CheckHeld,
  others: Awaited<ReturnType<typeof holdCirclesOf>>,
): Promise<void> {
  if (!taking.isTried) {
    const unknown = await unknownThere(tx, taking.circleId, taking.what)
    if (unknown.length > 0) throw new NotRecognisedYet(unknown)
  }
  await takeAway(tx, taking.circleId, [taking.what, ...others], () => write(tx, taking, held))
  if (held.author) await tellNew(tx, [held.author])
}

async function homesOfTheirs(tx: DatabasePort, parent: PersonId): Promise<CircleId[]> {
  const theirs = await tx.query<{ id: ChildId }>(
    'select child_id as id from guardian where person_id = $1 and agreed_at is not null',
    [parent],
  )
  return homesOf(
    tx,
    theirs.map(({ id }) => id),
  )
}

/** They are in it now, and so is a child of theirs, who can't be taken out meanwhile. */
async function isThereWithTheirChild(tx: DatabasePort, parent: PersonId, circleId: CircleId): Promise<boolean> {
  const [child] = await tx.query<{ id: ChildId }>(
    `select guardian.child_id as id from guardian join child on child.id = guardian.child_id
      where guardian.person_id = $1 and guardian.agreed_at is not null and ${isAllowedIn('guardian.child_id', '$2')}
      order by 1 limit 1`,
    [parent, circleId],
  )
  if (!child) return false
  if ((await whyNotForChild(tx, parent, { forChildId: child.id, circleIds: [circleId] })) !== null) return false
  return isStillIn(tx, parent, [circleId])
}

async function isDownAlready(tx: DatabasePort, { by, circleId, what: { kind, id } }: Taking): Promise<boolean> {
  const down = await tx.query(
    `select 1 from taken_down down where circle_id = $1 and by_id = $2 and is_for_child and kind = $4 and thing_id = $3
        and lifted_at is null and ${isSameAs('down', kind, '$3')}`,
    [circleId, by, id, kind],
  )
  return down.length > 0
}

const IS_FINE_FOR_THEM = `(said.status = 'fine' or (said.status in ('reported', 'for_admin', 'disputed')
  and exists (select 1 from report where report.check_id = said.id and report.by_id = $3)))`
/** The same of a reply, which nobody can change. */
const IS_REPLY_THERE = `select 1 from post join safety_check said on said.id = $4
  where post.id = $1 and post.reply_in = $2 and ${isReplyThere('$3', '$5')} and ${IS_FINE_FOR_THEM}`
/** Nor what was asked or told. Only when a photo, a film or a page came with it. */
const IS_TURN_THERE = `select 1 from turn join thread on thread.id = turn.thread_id join safety_check said on said.id = $4
  where turn.id = $1 and thread.circle_id = $2 and turn.has_files and (turn.opens_at is null or turn.opens_at <= $5::timestamptz)
    and ${IS_FINE_FOR_THEM}`

/** It is there, and fine, or was until it was changed, or closed since they reported it themselves. Else nobody may learn of it. */
async function isThere(tx: DatabasePort, { by, circleId, what: { kind, id }, now }: Taking, held: CheckHeld) {
  if (kind === 'turn') return (await tx.query(IS_TURN_THERE, [id, circleId, by, held.id, now.toISOString()])).length > 0
  const there = await tx.query(
    `with clock as (select $5::timestamptz)
     select 1 from ${kind}_circle at join safety_check said on said.id = $4
      where at.${kind}_id = $1 and at.circle_id = $2 and ((${isOpen[kind]} and said.status = 'fine')
         or ${wasOpen[kind]}
         or (${isOpen[kind]} and said.status in ('reported', 'for_admin', 'disputed')
             and exists (select 1 from report where report.check_id = said.id and report.by_id = $3)))
     ${kind === 'post' ? `union all ${IS_REPLY_THERE}` : ''}`,
    [id, circleId, by, held.id, now.toISOString()],
  )
  return there.length > 0
}

/**
 * As SQL: the yes an admin gave to `back` was also about whatever `$3` could say. So it was for whoever took it down, and
 * for those who look after a child with them, but never for a parent of another child that it was made for.
 */
const isAnswered = `($3 = any(back.guardian_ids)
  and (back.by_id is null or back.by_id = $3 or exists (
    select 1 from was_parent did join was_parent mine using (child_mark)
     where did.person_id = back.by_id and mine.person_id = $3))
  and not exists (select 1 from was_parent mine
     where mine.person_id = $3 and mine.child_mark in (${childrenOf('$1')})
       and not exists (select 1 from was_parent did where did.person_id = back.by_id and did.child_mark = mine.child_mark)))`

/**
 * They see it, or did until they reported it. What an admin let back stays, for these parents, as long as it says the same.
 * An answer about what a core member took out says nothing about a child.
 */
async function isForThem(tx: DatabasePort, { by, circleId, what: { kind, id }, now }: Taking, held: CheckHeld) {
  const theirs = await tx.query(
    `with clock as (select $6::timestamptz)
     select 1 from ${FROM[kind]}
      where ${kind}.id = $1 and (${maySee[kind]} or ${had[kind]} or exists (select 1 from report where report.check_id = $4 and report.by_id = $3))
        and not exists (select 1 from taken_down back where back.circle_id = $2 and back.is_for_child and back.admins_said = 'open'
                           and back.lifted_at is not null and back.content = $5 and ${isAnswered})`,
    [id, circleId, by, held.id, wholeOf(held.content), now.toISOString()],
  )
  return theirs.length > 0
}

/** A core member's own children have nothing to do with it, so the other parent of these can still decide. */
const write = (
  tx: DatabasePort,
  { by, circleId, what: { kind, id }, isForChild }: Taking & { isForChild: boolean },
  { author, content, thing }: CheckHeld,
) =>
  tx.query(
    `insert into taken_down (circle_id, author_id, by_id, guardian_ids, kind, thing_id, content, paths, prints, is_for_child, stood_under)
     select $1, $2, $3, array(select $3::uuid union
              select other.person_id from was_parent mine join was_parent other on other.child_mark = mine.child_mark
               where mine.person_id = $3 and $8::boolean
              union ${parentsOf(childrenOf('$5::uuid'))}),
            $4, $5, $6, $7::text[],
            array(select distinct mark from media cross join lateral unnest(array[print, ${AS_BIG_AS}]) mark
                   where path = any($7::text[]) and mark is not null), $8::boolean,
            (select coalesce(under_post, under_memory, under_letter) from post where id = $5::uuid)`,
    [circleId, author, by, kind, id, wholeOf(content), thing.files.map(({ path }) => path), isForChild],
  )
