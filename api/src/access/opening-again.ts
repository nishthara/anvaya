import { isAllowedIn } from './children-here'
import { mayHearOnceBack } from './hearing'
import { isOneOf } from './prints'
import { isSafeFor } from './safe'
import { isForAHiddenChildIn } from './seeing-posts'
import { isReplyFor } from './seeing-replies'
import { MAKER } from './taken-down'
import type { Now, Viewer } from './viewer'

const isPostFor = (down: string, viewer: Viewer, now: Now) => `exists (select 1 from post
  where ${down}.kind = 'post' and post.id = ${down}.thing_id
    and ${isSafeFor({ kind: 'post', id: 'post.id', author: `post.${MAKER.post}` }, viewer)}
    and case when post.reply_in is not null then ${isReplyFor(viewer, now)}
      else (cardinality(post.was_for) = 0 or ${isAllowedIn('post.child_id', `${down}.circle_id`)}) and not (
        select ${isForAHiddenChildIn('there', viewer)} from (select post.id as post_id, ${down}.circle_id as circle_id) there) end)`

const isMemoryFor = (down: string, viewer: Viewer) => `exists (select 1 from memory
  where ${down}.kind = 'memory' and memory.id = ${down}.thing_id
    and ${isSafeFor({ kind: 'memory', id: 'memory.id', author: `memory.${MAKER.memory}` }, viewer)})`

/** At most one row, so it is asked as a value: Postgres would plan an "exists" in two ways, with all that is within it. */
const isStoryFor = (
  down: string,
  viewer: Viewer,
) => `(${down}.kind = 'turn' and coalesce((select ${mayHearOnceBack(viewer)} from turn join thread on thread.id = turn.thread_id
  where turn.id = ${down}.thing_id and thread.circle_id = ${down}.circle_id), false))`

/**
 * Whether somebody may open again what they took out of a circle, as SQL over a row of `taken_down` under this name. The
 * one definition. Only since its author asked for it back, who read there that they may, and only while it says what it
 * said then. It opens nothing that they wouldn't find anyway, and they still have to be who may let it back.
 */
export const mayOpenAgain = (down: string, viewer: Viewer, now: Now) => `(${down}.by_id = ${viewer}
  and ${down}.may_be_opened and not ${down}.says_else and ${down}.lifted_at is null
  and exists (select 1 from circle_member mine where mine.circle_id = ${down}.circle_id and mine.person_id = ${viewer}
               and mine.removed_at is null and (${down}.is_for_child or mine.role = 'core'))
  and exists (select 1 from safety_check looked where looked.thing_id = ${down}.thing_id and looked.status = 'fine'
               and ${isOneOf(`${down}.content`, 'looked.content')})
  and (${isPostFor(down, viewer, now)} or ${isMemoryFor(down, viewer)} or ${isStoryFor(down, viewer)}))`

/** The files that are in it itself, as SQL over the same. Nothing else that is in a memory. */
export const filesIn = (down: string) => `(
  select recording.id as media_id, -1 as place from turn told join media recording on recording.path = told.audio_path
   where ${down}.kind = 'turn' and told.id = ${down}.thing_id
  union all select media_id, place from turn_media where ${down}.kind = 'turn' and turn_id = ${down}.thing_id
  union all select media_id, place from post_media where ${down}.kind = 'post' and post_id = ${down}.thing_id
  union all select media_id, place from memory_thing where ${down}.kind = 'memory' and memory_id = ${down}.thing_id and media_id is not null)`
