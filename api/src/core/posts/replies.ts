import type { CircleId, HasReplies, Input, MediaId, Output, PersonId, PostId, Reply } from '@anvaya/shared'
import type { Counting } from '../../access/counting'
import { checkFor } from '../../access/safe'
import { marksIn, maySeeThing } from '../../access/seeing-memories'
import { isThereIn, maySeeReply, UNDER } from '../../access/seeing-replies'
import { onceOnly } from '../../access/sent-once'
import type { Sending } from '../../access/sent-once'
import { isStillIn, mustStillBeHere } from '../../access/still-in'
import { isTakenDown, takenDownOf } from '../../access/taken-down'
import type { DatabasePort } from '../../integrations/ports'
import { leaveOutNulls } from '../for-child'
import type { Found } from '../for-child'
import { orUnusable } from '../letters'
import type { Letters } from '../letters'
import { MEDIA } from '../media'
import { named } from '../named'
import { microseconds, pageFrom, placeIn } from '../page'
import type { Checking } from '../safety'
import { AFTER_THE_WAIT } from '../sharing'
import type { Waiting } from '../sharing'
import { isoTime } from '../time'
import { addMedia } from './files'
import { keepFromWhoSeesNoChild } from './hidden'

export interface RepliesNeeds {
  db: DatabasePort
  contentsOf: Letters['contentsOf']
  counting: Pick<Counting, 'within'>
  safety: Pick<Checking, 'mark' | 'settled'>
  waiting: Pick<Waiting, 'minutesFor'>
  now: () => Date
}

const A_DAY = 50
type Refused = 'not_found' | 'invalid_request' | 'taken_out'
/** As SQL: the marks of the children whom something in the memory `$4` is for, as far as whoever replies sees it. */
const CHILDREN_THEY_SEE = `array(${marksIn('$4', maySeeThing('$1', '$6'))})`
/** The marks of a letter, which is for one child at most, and for none any more once it is kept without the name. */
const CHILD_OF_LETTER = `coalesce((select was_for from letter where id = $4 and not is_nameless), '{}')`
/** Whoever sees a post for a child sees the child, and it goes from the circle with the child. */
const WAS_FOR = { post: `'{}'`, memory: CHILDREN_THEY_SEE, letter: CHILD_OF_LETTER } as const
type Row = Found<Reply> & { place: string }

const AT = microseconds('post.reply_opens_at')
const REPLY = `post.id, post.reply_in as "circleId", ${named('author')} as author, post.text,
  (select coalesce(json_agg(one order by one.place), '[]')
     from (select ${MEDIA}, place from media join post_media on media_id = id where post_id = post.id) one) as media,
  ${isoTime('post.reply_opens_at')} as at,
  case when post.author_id = $1 and post.reply_opens_at > now() then ${isoTime('post.reply_opens_at')} end as "opensAt",
  ${takenDownOf('post', 'post.author_id = $1')} as "takenDown",
  ${checkFor({ kind: 'post', id: 'post.id' }, '$1')} as check, null as "forChild"`

/** Nothing of it stays. */
class IsOut extends Error {
  override readonly name = 'IsOut'
}
const orTakenOut = (error: unknown): 'taken_out' => {
  if (error instanceof IsOut) return 'taken_out'
  throw error
}

/** What people say under a post or a memory, each in one circle. A reply is a row in `post`, which `posts` owns. */
export function createReplies({ db, contentsOf, counting, safety, waiting, now }: RepliesNeeds) {
  async function see(viewer: PersonId, replyId: PostId, on: DatabasePort = db): Promise<Reply | null> {
    const [reply] = await on.query<Found<Reply>>(
      `select ${REPLY} from post join person author on author.id = post.author_id where post.id = $2 and ${maySeeReply('$1', '$3')}`,
      [viewer, replyId, now().toISOString()],
    )
    return reply ? leaveOutNulls(reply) : null
  }

  async function sendOnce(author: PersonId, input: Input<'sendReply'>, sending?: Sending): Promise<Reply | Refused> {
    const { circleId, to, text, recordingId } = input
    const chosen = [...(recordingId === null ? [] : [recordingId]), ...(input.mediaIds ?? [])]
    const send = async (tx: DatabasePort): Promise<Reply | Refused> => {
      if (!(await holdToReply(tx, author, circleId, to, now()))) return 'not_found'
      const { mediaIds } = await contentsOf(tx, author, { text, mediaIds: chosen })
      if (!(await isEachInItsPlace(tx, recordingId, mediaIds))) return 'invalid_request'
      const [reply] = await tx.query<{ id: PostId }>(
        `insert into post (author_id, text, reply_in, ${UNDER[to.kind]}, reply_opens_at, was_for)
         values ($1, $2, $3, $4, ${AFTER_THE_WAIT('$5')}, ${WAS_FOR[to.kind]}) returning id`,
        [
          author,
          text,
          circleId,
          to.id,
          await waiting.minutesFor(tx, author, to),
          ...(to.kind === 'memory' ? [now().toISOString()] : []),
        ],
      )
      if (!reply) throw new Error('An insert returned no id')
      await keepFromWhoSeesNoChild(tx, { replyId: reply.id, circleId, to, now: now() })
      await addMedia(tx, reply.id, mediaIds)
      await safety.mark(tx, { kind: 'post', id: reply.id })
      // The same again, while it is out. It would only wait where nobody finds it.
      if (await isTakenDown(tx, { kind: 'post', id: reply.id }, [circleId])) throw new IsOut()
      return (await see(author, reply.id, tx)) ?? 'not_found'
    }
    return db.transaction(onceOnly(sending, send)).catch(orTakenOut).catch(orUnusable)
  }

  return {
    see: (viewer: PersonId, replyId: PostId) => see(viewer, replyId),

    /** `not_found` for whatever they can't see in that circle, so nobody learns that it is there. */
    async send(author: PersonId, input: Input<'sendReply'>, sending?: Sending) {
      const sent = await counting.within(
        [{ kind: 'reply', of: author, most: A_DAY }],
        () => sendOnce(author, input, sending),
        (outcome) => typeof outcome !== 'string',
      )
      if (typeof sent === 'string') return sent
      await safety.settled({ kind: 'post', id: sent.id })
      return (await see(author, sent.id)) ?? 'not_found'
    },

    async under(
      viewer: PersonId,
      { circleId, kind, id, before, limit }: Input<'seeReplies'>,
    ): Promise<Output<'seeReplies'> | Refused> {
      const from = placeIn(before)
      if (from === undefined) return 'invalid_request'
      if (!(await isThere(db, viewer, circleId, { kind, id }, now()))) return 'not_found'
      const rows = await db.query<Row>(
        `select ${REPLY}, ${AT}::text as place from post join person author on author.id = post.author_id
          where post.${UNDER[kind]} = $2 and post.reply_in = $3 and ${maySeeReply('$1', '$7')}
            and ($4::bigint is null or (${AT}, post.id) < ($4::bigint, $5::uuid))
          order by ${AT} desc, post.id desc limit $6`,
        [viewer, id, circleId, from?.at ?? null, from?.id ?? null, limit + 1, now().toISOString()],
      )
      const { shown, next } = pageFrom(
        rows.map(({ place, ...reply }) => ({ at: place, id: reply.id, reply })),
        limit,
      )
      return { items: shown.map(({ reply }) => leaveOutNulls(reply)).toReversed(), next }
    },
  }
}

/** Whether they can reply to it there. Until the transaction ends it can’t be deleted, and nobody can leave. */
async function holdToReply(tx: DatabasePort, author: PersonId, circleId: CircleId, to: HasReplies, now: Date) {
  if (!(await isStillIn(tx, author, [circleId]))) return false
  await mustStillBeHere(tx, author)
  // Only once it is held is it asked whether they still see it there.
  await tx.query(`select 1 from ${to.kind} where id = $1 for key share`, [to.id])
  if (!(await isThere(tx, author, circleId, to, now))) return false
  return to.kind !== 'letter' || (await isReaderThere(tx, to.id))
}

/** They are in the circle, and see it there now. */
async function isThere(db: DatabasePort, viewer: PersonId, circleId: CircleId, { kind, id }: HasReplies, now: Date) {
  const there = await db.query(
    `with clock as (select $4::timestamptz)
     select 1 from ${kind} above where above.id = $3 and ${isThereIn(kind, 'above', '$2::uuid', '$1', { now: '$4' })}`,
    [viewer, circleId, id, now.toISOString()],
  )
  return there.length > 0
}

/** Of a letter to one person, both are still in its circle. Else nobody would read what is said under it. */
async function isReaderThere(tx: DatabasePort, letterId: string): Promise<boolean> {
  const there = await tx.query(
    `select 1 from letter where id = $1 and (to_everyone or not exists (
       select 1 from (select from_id as id union select person_id from letter_delivery where letter_id = letter.id) one
        where not exists (select 1 from circle_member here
          where here.circle_id = letter.circle_id and here.person_id = one.id and here.removed_at is null)))`,
    [letterId],
  )
  return there.length > 0
}

/** One recording at most, and nothing else in its place. */
async function isEachInItsPlace(tx: DatabasePort, recordingId: MediaId | null, mediaIds: MediaId[]): Promise<boolean> {
  const others = await tx.query(
    `select 1 from media where id = any($1::uuid[]) and (kind = 'voice') is distinct from (id is not distinct from $2::uuid)`,
    [mediaIds, recordingId],
  )
  return others.length === 0
}
