import { mayHear } from './hearing'
import { filesIn, mayOpenAgain } from './opening-again'
import { isClosedFile, maySeePictureOf } from './safe'
import { maySeeLetter } from './seeing-letters'
import { maySeeMemory } from './seeing-memories'
import { maySeePost } from './seeing-posts'
import { maySeeReply } from './seeing-replies'
import type { Param } from './viewer'

/**
 * Whether it is so for one of a few rows, as SQL. The same as an "exists", which Postgres would plan in two ways, with all
 * that is within it. For a long rule that takes longer than looking.
 */
const isSoForOne = (rule: string, rows: string) => `coalesce((select bool_or(${rule}) from ${rows}), false)`

/**
 * Who may open a file, as SQL over `media`. The one definition. Whoever can see the thing it belongs to may: a post, a
 * letter, a memory, a question or a story, or a profile, which everyone in the same circle sees. Its owner may too, but what is in a story
 * follows the story: whoever took somebody's place owns what they told, before anyone has said that it is them.
 * A picture or film in something that was closed opens for nobody. Whoever took something out may open it once more before
 * they decide: see opening-again. For everybody else, what was taken out of a circle comes back there through
 * none of these: tests/integration/taken-down-doors.test.ts lists them, and a new one belongs there.
 */
export function maySeeMedia(viewer: Param, nowParam: Param): string {
  return `(media.deleted_at is null and not ${isClosedFile} and (
    (select (media.owner_id = ${viewer} and coalesce(bool_and(hears), true)) or coalesce(bool_or(hears and is_beside), false)
       from (select ${mayHear(viewer)} as hears, held.is_beside
               from (select id, false as is_beside from turn where audio_path = media.path
                     union all select turn_id, true from turn_media where media_id = media.id) held
               join turn on turn.id = held.id join thread on thread.id = turn.thread_id) those)
    or ${isSoForOne(
      `${maySeePost(viewer)} or ${maySeeReply(viewer, nowParam)}`,
      'post_media join post on post.id = post_media.post_id where post_media.media_id = media.id',
    )}
    or ${isSoForOne(
      maySeeLetter(viewer, nowParam),
      'letter_media join letter on letter.id = letter_media.letter_id where letter_media.media_id = media.id',
    )}
    or exists (
      select 1 from memory_thing join memory on memory.id = memory_thing.memory_id
       where memory_thing.media_id = media.id and ${maySeeMemory(viewer)})
    or ${isSoForOne(
      mayOpenAgain('down', viewer, nowParam),
      `taken_down down
       where down.by_id = ${viewer} and down.may_be_opened and media.id in (select media_id from ${filesIn('down')} its)`,
    )}
    or exists (
      select 1 from person owner
        join circle_member theirs on theirs.person_id = owner.id and theirs.removed_at is null
        join circle_member mine on mine.circle_id = theirs.circle_id and mine.removed_at is null
       where owner.picture_id = media.id and mine.person_id = ${viewer}
         and ${maySeePictureOf('owner', 'mine.circle_id', viewer)})
  ))`
}
