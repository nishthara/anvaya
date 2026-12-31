import { isHeldFrom, isSafeFor, wasOpened } from './safe'
import type { Reach } from './safe'
import { isTalking, mayHear } from './hearing'
import { maySeeLetter, waitsForItsSender } from './seeing-letters'
import { isMemoryOpenIn, maySeePost } from './seeing-posts'
import type { Clock } from './seeing-posts'
import { onlyThis } from './viewer'
import type { Param, Viewer } from './viewer'

/**
 * Who may open a memory, as SQL over `memory`. The one definition: can() and every list use it.
 * Its owner always may. Others may while they are in a circle it has opened in, once it was looked at. So may they
 * open the files put straight into it, but nothing else that is in it.
 */
export function maySeeMemory(viewer: Viewer, by?: Clock, reach?: Reach): string {
  return `(memory.id in (
    select own.id from memory own where own.owner_id = ${viewer}${onlyThis(viewer, 'own.id', 'memory.id')}
    union all
    select shared.memory_id from memory_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = ${viewer} and viewer.removed_at is null and ${isMemoryOpenIn('shared', by, reach)}${onlyThis(viewer, 'shared.memory_id', 'memory.id')}
  ) and ${isSafeFor({ kind: 'memory', id: 'memory.id', author: 'memory.owner_id' }, viewer, reach)})`
}

/**
 * Whether someone could open a thing in a memory by itself, as SQL over `memory_thing`, with `post`, `turn`, `thread`
 * and `letter` joined where it has one. It asks the same rules as those things themselves, so a memory can never show
 * more. A file put straight into it goes wherever the memory goes.
 */
export function maySeeThing(viewer: Viewer, nowParam: Param): string {
  return `case
    when memory_thing.post_id is not null then ${maySeePost(viewer)}
    when memory_thing.turn_id is not null then ${mayHear(viewer)}
    when memory_thing.letter_id is not null then ${maySeeLetter(viewer, nowParam)}
    else true end`
}

/**
 * The conversation of the first story in a memory that this person finds there, as SQL over `memory`. What its owner can't
 * hear any more is there for nobody. Null doesn't say whether there is one that they can't hear.
 */
export const firstThreadIn = (viewer: Viewer) => `(
  select thread.id from memory_thing
    join turn on turn.id = memory_thing.turn_id join thread on thread.id = turn.thread_id
   where memory_thing.memory_id = memory.id and ${mayHear(viewer)} and ${mayHear('memory.owner_id')}
   order by memory_thing.place limit 1)`

/**
 * As SQL over the same: it was ever made for a child, or a story is about something asked for one. Whoever is there by now,
 * and whether there is still a child, makes no difference, so the word that there is more never comes or goes with a child.
 */
const wasForAChild = `(post.was_for <> '{}' or letter.was_for <> '{}' or exists (
  select 1 from turn asked join thread near on near.id = asked.thread_id
   where asked.was_for <> '{}' and (near.gathering_id = thread.gathering_id or near.id = thread.told_under)))`

/**
 * As SQL: the marks of all children that something in this memory was ever made for. With `sees`, a rule over
 * `memory_thing` with the same tables joined, only what fits it.
 */
export const marksIn = (memory: string, sees = 'true') => `select mark from memory_thing
    left join post on post.id = memory_thing.post_id left join letter on letter.id = memory_thing.letter_id
    left join turn on turn.id = memory_thing.turn_id left join thread on thread.id = turn.thread_id
    cross join lateral (select unnest(post.was_for || letter.was_for) union
      select unnest(asked.was_for) from turn asked join thread near on near.id = asked.thread_id
       where near.gathering_id = thread.gathering_id or near.id = thread.told_under) made_for (mark)
   where memory_thing.memory_id = ${memory} and ${sees}`

/**
 * Whether a thing in a memory is held, or is between this person and somebody who has yet to say "Yes, that's them", as
 * SQL like the one above. They are never told that there is such a thing, not even after "Not them".
 * Nor of one that was made for a child, whoever may see it. A post that nobody else has ever seen is as good as private, so nothing changes for them when somebody shares it.
 */
export function waitsForThem(viewer: Param): string {
  return `case
    when ${wasForAChild} then true
    when memory_thing.post_id is not null then
      ${isHeldFrom({ kind: 'post', id: 'post.id', author: 'post.author_id' }, viewer)}
      and ${wasOpened({ kind: 'post', id: 'post.id' })}
    when ${isHeldFrom({ kind: 'turn', id: 'memory_thing.turn_id', author: 'turn.author_id' }, viewer)} then true
    when ${isHeldFrom({ kind: 'letter', id: 'memory_thing.letter_id', author: 'letter.from_id' }, viewer)} then true
    when memory_thing.turn_id is not null then
      ${viewer} in (thread.asked_by, thread.teller_id) and not ${isTalking(viewer)}
    when memory_thing.letter_id is not null then exists (
      select 1 from letter_delivery mine
       where mine.letter_id = letter.id and mine.person_id = ${viewer} and ${waitsForItsSender('mine')})
    else false end`
}
