import type { Gone } from '@anvaya/shared'
import { mayHear } from './hearing'
import { filesIn, mayOpenAgain } from './opening-again'
import { isComing, maySeeLetter } from './seeing-letters'
import { maySeeMemory } from './seeing-memories'
import { maySeePost, SOON } from './seeing-posts'
import type { Clock } from './seeing-posts'
import { maySeeReading, READING_PLACE } from './seeing-readings'
import { maySeeReply } from './seeing-replies'

/** All as SQL over `watcher`, who is a person. */
interface Watched {
  from: string
  /** Everybody who could see it, and maybe some who can't. Only so that not every person there is has to be asked about. */
  people: string
  sees: string
  /** Only where the clock opens something: the same with what opens in a moment, and when that is. Null when they needn't wait. */
  soon?: { sees: string; opens: string }
  /** Where its files are, for a row `gone` that names it. Null when it has none. */
  files: string | null
}

/** Whoever took something out may open it again for a while. Their screens hear only that there is something new to ask for. */
export type Kind = Gone['kind'] | 'taken_down'

const WATCHER = 'watcher.id'
/** The app's own clock, or without it the database's: see `sight-looking`. */
const NOW = '(select now from clock)'
const membersOf = (circle: string) =>
  `select member.person_id from circle_member member where member.circle_id = ${circle} and member.removed_at is null`
const membersWith = (kind: 'post' | 'memory') => `select member.person_id from circle_member member
  join ${kind}_circle at on at.circle_id = member.circle_id where at.${kind}_id = ${kind}.id and member.removed_at is null`

const unlessTheirs = (author: string, opens: string) => `case when ${author} <> ${WATCHER} then ${opens} end`
const opensFor = (kind: 'post' | 'memory', author: string) =>
  unlessTheirs(
    `${kind}.${author}`,
    `(select min(at.shared_at) from ${kind}_circle at join circle_member mine on mine.circle_id = at.circle_id
       where at.${kind}_id = ${kind}.id and mine.person_id = ${WATCHER} and mine.removed_at is null)`,
  )

/** An envelope says that a letter is coming, and names it. */
const orItsEnvelope = (
  by: Clock,
) => `(${maySeeLetter(WATCHER, '$3', by)} or exists (select 1 from letter_delivery coming
  where coming.letter_id = letter.id and coming.person_id = ${WATCHER} and ${isComing('coming', WATCHER, '$3', by)}))`

const hearsSomething = (by?: Clock) =>
  `exists (select 1 from turn where turn.thread_id = thread.id and ${mayHear(WATCHER, by)})`

/** A reply is a post that is in one circle in another way. */
const postOrReply = (by?: Clock) => `(${maySeePost(WATCHER, by)} or ${maySeeReply(WATCHER, NOW, by)})`

/** Everything that an open screen can be told to drop. A new kind doesn't compile until it says who sees it. */
export const KINDS: Record<Kind, Watched> = {
  post: {
    from: 'post',
    people: `select post.author_id union ${membersWith('post')} union ${membersOf('post.reply_in')}`,
    sees: postOrReply(),
    soon: {
      sees: postOrReply(SOON),
      opens: `coalesce(${unlessTheirs('post.author_id', 'post.reply_opens_at')}, ${opensFor('post', 'author_id')})`,
    },
    files: 'select path from media join post_media on media_id = media.id where post_id = gone.id',
  },
  memory: {
    from: 'memory',
    people: `select memory.owner_id union ${membersWith('memory')}`,
    sees: maySeeMemory(WATCHER),
    soon: { sees: maySeeMemory(WATCHER, SOON), opens: opensFor('memory', 'owner_id') },
    files: 'select path from media join memory_thing on media_id = media.id where memory_id = gone.id',
  },
  letter: {
    from: 'letter',
    people: `select letter.from_id union select person_id from letter_delivery where letter_id = letter.id`,
    sees: orItsEnvelope('now()'),
    soon: { sees: orItsEnvelope(SOON), opens: unlessTheirs('letter.from_id', 'letter.opens_at') },
    files: 'select path from media join letter_media on media_id = media.id where letter_id = gone.id',
  },
  thread: {
    from: 'thread',
    people: membersOf('thread.circle_id'),
    sees: hearsSomething(),
    soon: {
      sees: hearsSomething(SOON),
      opens: unlessTheirs('thread.asked_by', '(select max(opens_at) from turn where thread_id = thread.id)'),
    },
    files: null,
  },
  turn: {
    from: 'turn join thread on thread.id = turn.thread_id',
    people: membersOf('thread.circle_id'),
    sees: mayHear(WATCHER),
    soon: { sees: mayHear(WATCHER, SOON), opens: unlessTheirs('turn.author_id', 'turn.opens_at') },
    files: `select audio_path from turn where id = gone.id
      union all select path from media join turn_media on media_id = media.id where turn_id = gone.id
      union all select content->>'path' from derived where turn_id = gone.id and kind = 'read_aloud'`,
  },
  reading: {
    from: 'reading',
    people: membersOf('reading.circle_id'),
    sees: maySeeReading(WATCHER),
    files: `select ${READING_PLACE} from reading where id = gone.id`,
  },
  word: {
    from: `(select kept_word.id, turn_id from kept_word) word join turn on turn.id = word.turn_id
      join thread on thread.id = turn.thread_id`,
    people: membersOf('thread.circle_id'),
    sees: mayHear(WATCHER),
    files: null,
  },
  taken_down: {
    from: 'taken_down',
    people: 'select taken_down.by_id',
    sees: mayOpenAgain('taken_down', WATCHER, NOW),
    files: `select path from taken_down cross join lateral ${filesIn('taken_down')} its join media on media.id = its.media_id where taken_down.id = gone.id`,
  },
  circle: { from: 'circle', people: membersOf('circle.id'), sees: 'true', files: null },
}
