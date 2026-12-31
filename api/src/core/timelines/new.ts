import type { CircleId, PersonId, SeenThing } from '@anvaya/shared'
import { maySeeLetter } from '../../access/seeing-letters'
import { maySeeMemory } from '../../access/seeing-memories'
import { isMemoryOpenIn, isPostOpenIn, maySeePost } from '../../access/seeing-posts'
import { hasRepliedIn, KINDS_WITH_REPLIES, maySeeReply, UNDER } from '../../access/seeing-replies'
import { holdEveryPlaceOf, mustStillBeHere } from '../../access/still-in'
import type { Param } from '../../access/viewer'
import type { DatabasePort } from '../../integrations/ports'
import { keptQuestion } from '../kept-question'

/**
 * What is new to somebody of posts, letters and memories: all of it is decided here, and nowhere else. Of what was said
 * in a conversation, the news decides. Owns: seen.
 */
type Kind = SeenThing['kind']
const MAKER = { post: 'author_id', letter: 'from_id', memory: 'owner_id' } as const
const KINDS = ['post', 'letter', 'memory'] as const

const maySee = (kind: Kind, viewer: Param, now: Param) =>
  ({
    post: maySeePost(viewer),
    letter: maySeeLetter(viewer, now),
    memory: maySeeMemory(viewer),
  })[kind]

const isThere = {
  post: (viewer: Param) => isPostOpenIn('at', viewer),
  memory: () => isMemoryOpenIn('at'),
}
/** Shared with a circle of theirs since they came there, as SQL. What is still to open there doesn't count yet. */
const cameSince = (kind: 'post' | 'memory', viewer: Param) => `exists (
  select 1 from ${kind}_circle at join circle_member mine on mine.circle_id = at.circle_id
   where at.${kind}_id = ${kind}.id and mine.person_id = ${viewer} and mine.removed_at is null
     and ${isThere[kind](viewer)} and at.shared_at > mine.came_at)`
/** To them alone, however long it waited. Or to everyone, and it landed since then. */
const landedSince = (viewer: Param) => `(not letter.to_everyone or exists (
  select 1 from letter_delivery came join circle_member mine
      on mine.circle_id = letter.circle_id and mine.person_id = came.person_id
   where came.letter_id = letter.id and came.person_id = ${viewer} and came.lands_at > mine.came_at))`

/** As SQL over the table of its kind, for what they may see. The same wherever they see it. */
export const isNew = (kind: Kind, viewer: Param) => `(${kind}.${MAKER[kind]} <> ${viewer}
  and ${kind === 'letter' ? landedSince(viewer) : cameSince(kind, viewer)}
  and not exists (select 1 from seen where seen.person_id = ${viewer} and seen.${kind}_id = ${kind}.id))`

/** A reply of somebody else's, sent since they came there, and they haven't opened what it stands under since then. */
export const isNewReply = (
  circle: string,
  viewer: Param,
  now: Param,
) => `(post.author_id <> ${viewer} and ${hasRepliedIn(circle, viewer, now)}
  and exists (select 1 from circle_member mine where mine.circle_id = post.reply_in and mine.person_id = ${viewer}
                 and mine.removed_at is null and post.reply_opens_at > mine.came_at)
  and not exists (select 1 from seen where seen.person_id = ${viewer} and seen.post_id = post.id))`

/** All that stands under a row with an `id`, whoever may see it, as SQL. */
export const repliesTo = (row: string) =>
  KINDS_WITH_REPLIES.map((kind) => `select * from post where ${UNDER[kind]} = ${row}.id`).join(' union all ')

/**
 * Whether a row with a `kind` and an `id`, under this name, is new, as SQL. Of what was said under it, only in this
 * circle, or in any of theirs for null: a circle and its timeline say the same. The long rule stands here once, and each
 * kind is found by its own index.
 */
export const isNewEntry = (row: string, viewer: Param, circle: string, now: Param) => `(case ${row}.kind
  ${KINDS.map(
    (kind) =>
      `when '${kind}' then exists (select 1 from ${kind} where ${kind}.id = ${row}.id and ${isNew(kind, viewer)})`,
  ).join('\n  ')}
  else false end or exists (
  select 1 from (${repliesTo(row)}) post
   where ${isNewReply(circle, viewer, now)}))`

const newThings = (kind: 'post' | 'memory') => `
    select at.circle_id from ${kind} join ${kind}_circle at on at.${kind}_id = ${kind}.id
     where ${isThere[kind]('$1')} and ${isNew(kind, '$1')} and ${maySee(kind, '$1', '$2')}`
export const WITH_NEW_THINGS = keptQuestion<{ id: CircleId }>(
  'circles_with_new_things_5',
  ['uuid', 'timestamptz'],
  `select distinct circle_id as id from (
       ${newThings('post')} union all ${newThings('memory')} union all
       select post.reply_in from post where ${isNewReply('null::uuid', '$1', '$2')} union all
       select letter.circle_id from letter
        where ${isNew('letter', '$1')} and ${maySee('letter', '$1', '$2')}) things`,
)

/** The circles that have such a thing on their timeline, also a letter that is only for them. */
export async function circlesWithNewThings(db: DatabasePort, viewer: PersonId, now: Date): Promise<CircleId[]> {
  const found = await WITH_NEW_THINGS.ask(db, [viewer, now.toISOString()])
  return found.map(({ id }) => id)
}

/** They have opened it, with what others said under it. Only what they can see, and what is their own was never new. */
export function markSeen(
  db: DatabasePort,
  viewer: PersonId,
  { kind, id }: SeenThing,
  now: Date,
): Promise<'seen' | 'not_found'> {
  return db.transaction(async (tx) => {
    await holdEveryPlaceOf(tx, viewer)
    await mustStillBeHere(tx, viewer)
    const [thing] = await tx.query<{ isTheirs: boolean }>(
      `select ${kind}.${MAKER[kind]} = $1 as "isTheirs", $2::timestamptz as asked from ${kind}
        where ${kind}.id = $3 and ${maySee(kind, '$1', '$2')} for key share of ${kind}`,
      [viewer, now.toISOString(), id],
    )
    if (!thing) return 'not_found'
    await tx.query(
      `insert into seen (person_id, post_id) select $1::uuid, post.id from post
        where post.${UNDER[kind]} = $2 and post.author_id <> $1 and ${maySeeReply('$1', '$3')} for key share of post
       on conflict do nothing`,
      [viewer, id, now.toISOString()],
    )
    if (thing.isTheirs) return 'seen'
    await tx.query(`insert into seen (person_id, ${kind}_id) values ($1, $2) on conflict do nothing`, [viewer, id])
    return 'seen'
  })
}

export async function forgetSeenBy(tx: DatabasePort, personId: PersonId): Promise<void> {
  await tx.query('delete from seen where person_id = $1', [personId])
}

/**
 * When somebody leaves a circle, or everybody because it closes. What is still shared with another circle of theirs
 * stays, and so does a reply that was sent there. By what is left and not by what was shared here, because that may
 * have been taken back before.
 */
export async function forgetSeenIn(tx: DatabasePort, circleId: CircleId, personId: PersonId | null): Promise<void> {
  const isNowhereElse = (kind: 'post' | 'memory') => `(seen.${kind}_id is not null and not exists (
    select 1 from ${kind}_circle other join circle_member mine on mine.circle_id = other.circle_id
     where other.${kind}_id = seen.${kind}_id and other.circle_id <> $1
       and mine.person_id = seen.person_id and mine.removed_at is null))`
  const isReplyElsewhere = `exists (
    select 1 from post replied where replied.id = seen.post_id and replied.reply_in <> $1)`
  await tx.query(
    `delete from seen
      where seen.person_id in (select person_id from circle_member where circle_id = $1 and person_id = coalesce($2, person_id))
        and ((${isNowhereElse('post')} and not ${isReplyElsewhere}) or ${isNowhereElse('memory')}
             or seen.letter_id in (select id from letter where circle_id = $1 and to_everyone))`,
    [circleId, personId],
  )
}
