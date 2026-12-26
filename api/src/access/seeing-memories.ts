import { isAllowedIn, isHiddenFrom, isUnanswered, wasKeptFrom } from './children-here'
import { isHeldFrom, isSafeFor, wasOpened } from './safe'
import { isAboutAHiddenChild, isTalking, mayHear } from './hearing'
import { isNewIn, maySeeLetter, waitsForItsSender } from './seeing-letters'
import { isForAHiddenChildIn, isMemoryOpenIn, maySeePost } from './seeing-posts'
import type { Clock } from './seeing-posts'
import type { Param, Viewer } from './viewer'

/**
 * Who may open a memory, as SQL over `memory`. The one definition: can() and every list use it.
 * Its owner always may. Others may while they are in a circle it has opened in, once it was looked at. So may they
 * open the files put straight into it, but nothing else that is in it.
 */
export function maySeeMemory(viewer: Viewer, by?: Clock): string {
  return `(memory.id in (
    select own.id from memory own where own.owner_id = ${viewer}
    union all
    select shared.memory_id from memory_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = ${viewer} and viewer.removed_at is null and ${isMemoryOpenIn('shared', by)}
  ) and ${isSafeFor({ kind: 'memory', id: 'memory.id', author: 'memory.owner_id' }, viewer)})`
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
 * The same once the post is out of a circle where the memory still is: it must read there as before. Where the child
 * never was, nothing is hidden for their sake, or the sentence would come once the profile is gone.
 */
const isWhereItWas = (viewer: Param) => `exists (
  select 1 from (select memory_thing.post_id, memory_circle.circle_id from memory_circle
                  where memory_circle.memory_id = memory_thing.memory_id and memory_thing.post_id is not null) there
    join circle_member mine on mine.circle_id = there.circle_id join post made on made.id = there.post_id
   where mine.person_id = ${viewer} and mine.removed_at is null
     and (((${isAllowedIn('made.child_id', 'there.circle_id')} or ${isUnanswered('made.child_id', 'there.circle_id')})
           and ${isHiddenFrom('made.child_id', 'there.circle_id', viewer)})
       or ${wasKeptFrom('post', 'made.id', 'there.circle_id', viewer)}))`

/**
 * As SQL over the same: it is there for a child who is hidden from this person where they are, or it was. Where nothing
 * else is private in the memory, a word that there is more would tell them of the child.
 */
const isForAHiddenChild = (viewer: Param) => `(exists (
    select 1 from post_circle there join circle_member mine on mine.circle_id = there.circle_id
     where there.post_id = memory_thing.post_id and mine.person_id = ${viewer} and mine.removed_at is null
       and ${isForAHiddenChildIn('there', viewer)})
  or ${isWhereItWas(viewer)}
  or (memory_thing.turn_id is not null
      and (${isHiddenFrom('turn.child_id', 'thread.circle_id', viewer)} or ${isAboutAHiddenChild(viewer)}))
  or (memory_thing.letter_id is not null and ${isNewIn('letter', viewer)}))`

/**
 * Whether a thing in a memory is held, or is between this person and somebody who has yet to say "Yes, that's them", as
 * SQL like the one above. They are never told that there is such a thing, not even after "Not them".
 * Nor of one for a child who is hidden from them. A post that nobody else has ever seen is as good as private, so nothing changes for them when somebody shares it.
 */
export function waitsForThem(viewer: Param): string {
  return `case
    when ${isForAHiddenChild(viewer)} then true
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
