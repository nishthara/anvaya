import { hasChildWhoWent, hasHiddenChild, wasKeptFrom } from './children-here'
import { isFine, isSafeFor } from './safe'
import { hasLanded, maySeeLetter, waitsForItsSender } from './seeing-letters'
import { isMemoryOpenIn, isPostOpenIn } from './seeing-posts'
import type { Clock } from './seeing-posts'
import { isDownIn, MAKER } from './taken-down'
import type { Now, Viewer } from './viewer'

/** What can have replies under it. */
export type HasReplies = 'post' | 'memory' | 'letter'
type IsShared = Exclude<HasReplies, 'letter'>
export const UNDER = { post: 'under_post', memory: 'under_memory', letter: 'under_letter' } as const
export const KINDS_WITH_REPLIES = ['post', 'memory', 'letter'] as const

const isOpenThere = {
  post: isPostOpenIn,
  memory: (shared: string, _viewer: Viewer, by?: Clock) => isMemoryOpenIn(shared, by),
}

/** Letters go by the clock of the server, `now`, and all else by that of the database. */
interface When {
  now: Now
  by?: Clock | undefined
}

/**
 * Somebody who is in its circle has this letter. Its sender has too once it has reached anybody: until then they can still
 * take it back. Takes the letter, the circle, the viewer, the time by the server's clock and by the database's. A long rule
 * that many questions need, so the database keeps it: see core/kept-question.
 */
export const LETTER_THERE = {
  name: 'letter_there_2',
  takes: ['uuid', 'uuid', 'uuid', 'timestamptz', 'timestamptz'],
  sql: `select true as there from letter join circle_member reader on reader.circle_id = letter.circle_id
     where letter.id = $1 and letter.circle_id = $2 and reader.person_id = $3 and reader.removed_at is null
       and (letter.from_id <> $3 or exists (select 1 from letter_delivery arrived
         where arrived.letter_id = letter.id and ${hasLanded('arrived', '$4', '$5')} and not ${waitsForItsSender('arrived')}))
       and ${isFine({ kind: 'letter', id: 'letter.id' })} and ${maySeeLetter('$3', '$4', '$5')}`,
}
const isLetterThere = (thing: string, circle: string, viewer: Viewer, { now, by = 'now()' }: When) =>
  `exists (select 1 from ${LETTER_THERE.name}(${thing}.id, ${circle}, ${viewer}, ${now}, ${by}))`

/**
 * Whether a thing can be seen in this one circle, by somebody who is in it, as SQL over a row of its table under another
 * name than that. Its maker sees it there too, from the moment it has opened. The same definitions as the thing itself.
 */
export const isThereIn = (kind: HasReplies, thing: string, circle: string, viewer: Viewer, when: When) =>
  kind === 'letter' ? isLetterThere(thing, circle, viewer, when) : isSharedThere(kind, thing, circle, viewer, when)

const isSharedThere = (kind: IsShared, thing: string, circle: string, viewer: Viewer, { by }: When) => `exists (
  select 1 from ${kind}_circle at join circle_member reader on reader.circle_id = at.circle_id
   where at.${kind}_id = ${thing}.id and at.circle_id = ${circle} and reader.person_id = ${viewer} and reader.removed_at is null
     and ${isOpenThere[kind]('at', viewer, by)} and ${isFine({ kind, id: `${thing}.id` })}
     and ${isSafeFor({ kind, id: `${thing}.id`, author: `${thing}.${MAKER[kind]}` }, viewer)})`

/** It has opened, and nobody took it out of its circle, as SQL over `post`. */
const IS_REPLY_OPEN = (by: Clock = 'now()') => `(post.reply_opens_at <= ${by} and not (
  select ${isDownIn('replied', 'post')} from (select post.id as post_id, post.reply_in as circle_id) replied))`

/**
 * Whoever sent it saw something for a child in the memory above, and this viewer can't see that child, or couldn't when
 * the profile went. From then on only whoever was there a minute before the reply is shown it, whatever they saw before.
 * Nobody tells them that something is missing. What was said before the child came into the memory, or by
 * somebody who couldn't see it there either, stays.
 */
const isAboutAHiddenChild = (viewer: Viewer) => `(cardinality(post.was_for) > 0 and (
  ${hasHiddenChild('post.was_for', viewer)} or ${wasKeptFrom('post', 'post.id', 'post.reply_in', viewer)}
  or (${hasChildWhoWent('post.was_for')} and not exists (
    select 1 from circle_member came where came.circle_id = post.reply_in and came.person_id = ${viewer}
       and came.came_at <= post.created_at - interval '1 minute'))))`

/** What it stands under is there for them, in the circle that it was sent to. */
const isUnderSomethingSeen = (viewer: Viewer, when: When) =>
  `(${KINDS_WITH_REPLIES.map(
    (kind) => `exists (select 1 from ${kind} above where above.id = post.${UNDER[kind]}
      and ${isThereIn(kind, 'above', 'post.reply_in', viewer, when)})`,
  ).join(' or ')})`

/**
 * Who may see a reply, as SQL over `post`. The one definition. `maySeePost` never says yes to one: whoever means replies
 * too has to ask this by name. A reply is there for whoever is in its circle now and can see there now what it stands
 * under. Its writer sees it before it opens, and when it was taken out.
 */
export const maySeeReply = (viewer: Viewer, now: Now, by?: Clock) => `(post.reply_in is not null
  and (post.author_id = ${viewer} or (${IS_REPLY_OPEN(by)} and not ${isAboutAHiddenChild(viewer)})) and ${isUnderSomethingSeen(viewer, { now, by })}
  and ${isSafeFor({ kind: 'post', id: 'post.id', author: 'post.author_id' }, viewer)})`

/**
 * What brings a thing up on the timeline, says who replied and is new, as SQL over `post`. One that hasn't opened or was
 * taken out does none of it, also for its writer. `circle`: null for any of theirs. Their circles come first, so that
 * Postgres looks at no reply elsewhere.
 */
export const hasRepliedIn = (circle: string, viewer: Viewer, now: Now) =>
  `(post.reply_in = any(array(select circle_id from circle_member where person_id = ${viewer} and removed_at is null))
  and (${circle} is null or post.reply_in = ${circle}) and ${IS_REPLY_OPEN()} and ${maySeeReply(viewer, now)})`

/** As `maySeeReply` for others, whether or not somebody has reported it, or an admin has yet to look at it. */
export const isReplyThere = (viewer: Viewer, now: Now) =>
  `(post.reply_in is not null and ${IS_REPLY_OPEN()} and not ${isAboutAHiddenChild(viewer)} and ${isUnderSomethingSeen(viewer, { now })})`

/** Whether they would find it, whether or not it has opened, or somebody took it out. */
export const isReplyFor = (viewer: Viewer, now: Now) =>
  `(not ${isAboutAHiddenChild(viewer)} and ${isUnderSomethingSeen(viewer, { now })})`

/** Either of the two, as SQL over `post`: whatever hangs on a row of `post`, such as its files or a report of it. */
export const placesOfPost = (post: string) => `select circle_id from post_circle where post_id = ${post}
  union all select replied.reply_in from post replied where replied.id = ${post} and replied.reply_in is not null`
