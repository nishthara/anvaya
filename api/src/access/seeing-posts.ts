import { isHiddenFrom, wasKeptFrom } from './children-here'
import { isBefore, isLookedAtAgain, isSafeFor } from './safe'
import type { Reach } from './safe'
import { isDownIn } from './taken-down'
import { onlyThis } from './viewer'
import type { Param, Viewer } from './viewer'

/**
 * Whether what is shared with a circle has opened there, as SQL over a row of `post_circle` or `memory_circle` under this
 * name. The one definition. Only the database's own clock says so. Until then nobody but whoever shared it may know of it.
 */
export const isOpenIn = (shared: string, by: Clock = 'now()') => `${shared}.shared_at <= ${by}`

/**
 * Up to when, as SQL. `now()` stands still in a transaction, so what opens while a change waits for its turn is seen by
 * others before the change ends. Whoever asks who may have seen something says `SOON`.
 */
export type Clock = 'now()' | typeof SOON | Param
export const SOON = `statement_timestamp() + interval '5 seconds'`

/** The same until the look at it began that isn't over yet. Where it came to since, nobody has had it. */
const wasOpenIn = (shared: string, kind: 'post' | 'memory') => `(${isOpenIn(shared)} and exists (
  select 1 from safety_check looked where looked.${kind}_id = ${shared}.${kind}_id and looked.closed_since > ${shared}.shared_at)
  and ${isLookedAtAgain({ kind, id: `${shared}.${kind}_id` })})`

/** Whether a post is hidden from this viewer there as something for a child, or was, over a row of `post_circle`. */
export const isForAHiddenChildIn = (shared: string, viewer: Viewer) => `(exists (
  select 1 from post made where made.id = ${shared}.post_id and ${isHiddenFrom('made.child_id', `${shared}.circle_id`, viewer)})
  or ${wasKeptFrom('post', `${shared}.post_id`, `${shared}.circle_id`, viewer)})`

/** The same as `isOpenIn` for a post and one viewer, over a row of `post_circle`. One for a child may be hidden from them. */
export const isPostOpenIn = (shared: string, viewer: Viewer, by?: Clock, reach?: Reach) =>
  `(${isBefore(reach) ? wasOpenIn(shared, 'post') : isOpenIn(shared, by)} and not ${isForAHiddenChildIn(shared, viewer)} and not ${isDownIn(shared, 'post')})`

/** The same for a memory, over a row of `memory_circle`. */
export const isMemoryOpenIn = (shared: string, by?: Clock, reach?: Reach) =>
  `(${isBefore(reach) ? wasOpenIn(shared, 'memory') : isOpenIn(shared, by)} and not ${isDownIn(shared, 'memory')})`

/**
 * Who may see a post, as SQL over `post`. The one definition: can() and every list use it.
 * Its author always does. Others do while they are in a circle it has opened in, once it was looked at.
 * A reply is never one of them, not even for its writer: `maySeeReply` is asked by name where replies belong.
 */
export function maySeePost(viewer: Viewer, by?: Clock, reach?: Reach): string {
  return `(post.reply_in is null and post.id in (
    select own.id from post own where own.author_id = ${viewer}${onlyThis(viewer, 'own.id', 'post.id')}
    union all
    select shared.post_id from post_circle shared
      join circle_member viewer on viewer.circle_id = shared.circle_id
     where viewer.person_id = ${viewer} and viewer.removed_at is null and ${isPostOpenIn('shared', viewer, by, reach)}${onlyThis(viewer, 'shared.post_id', 'post.id')}
  ) and ${isSafeFor({ kind: 'post', id: 'post.id', author: 'post.author_id' }, viewer, reach)})`
}
