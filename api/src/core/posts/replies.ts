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
      `select ${REPLY} from post join person author on author.id = post.author_id where post.id = $2 and ${maySeeReply('$1')}`,
      [viewer, replyId],
    )
    return reply ? leaveOutNulls(reply) : null
  }

  async function sendOnce(author: PersonId, input: Input<'sendReply'>, sending?: Sending): Promise<Reply | Refused> {
    const { circleId, to, text, recordingId } = input
    const chosen = [...(recordingId === null ? [] : [recordingId]), ...(input.mediaIds ?? [])]
    const send = async (tx: DatabasePort): Promise<Reply | Refused> => {
      if (!(await isStillIn(tx, author, [circleId]))) return 'not_found'
      await mustStillBeHere(tx, author)
      // It can't be deleted from here on. Only then is it asked whether they still see it there.
      await tx.query(`select 1 from ${to.kind} where id = $1 for key share`, [to.id])
      if (!(await isThere(tx, author, circleId, to))) return 'not_found'
      const { mediaIds } = await contentsOf(tx, author, { text, mediaIds: chosen })
      if (!(await isEachInItsPlace(tx, recordingId, mediaIds))) return 'invalid_request'
      const [reply] = await tx.query<{ id: PostId }>(
        `insert into post (author_id, text, reply_in, ${UNDER[to.kind]}, reply_opens_at, was_for)
         values ($1, $2, $3, $4, ${AFTER_THE_WAIT('$5')}, ${to.kind === 'memory' ? CHILDREN_THEY_SEE : "'{}'"}) returning id`,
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
      if (!(await isThere(db, viewer, circleId, { kind, id }))) return 'not_found'
      const rows = await db.query<Row>(
        `select ${REPLY}, ${AT}::text as place from post join person author on author.id = post.author_id
          where post.${UNDER[kind]} = $2 and post.reply_in = $3 and ${maySeeReply('$1')}
            and ($4::bigint is null or (${AT}, post.id) < ($4::bigint, $5::uuid))
          order by ${AT} desc, post.id desc limit $6`,
        [viewer, id, circleId, from?.at ?? null, from?.id ?? null, limit + 1],
      )
      const { shown, next } = pageFrom(
        rows.map(({ place, ...reply }) => ({ at: place, id: reply.id, reply })),
        limit,
      )
      return { items: shown.map(({ reply }) => leaveOutNulls(reply)).toReversed(), next }
    },
  }
}

/** They are in the circle, and see it there now. */
async function isThere(db: DatabasePort, viewer: PersonId, circleId: CircleId, { kind, id }: HasReplies) {
  const there = await db.query(
    `select 1 from ${kind} where ${kind}.id = $3 and ${isThereIn(kind, kind, '$2::uuid', '$1')}`,
    [viewer, circleId, id],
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
