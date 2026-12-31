import type { CircleId, Entry, EntryId, PersonId } from '@anvaya/shared'
import { hasRepliedIn, KINDS_WITH_REPLIES, UNDER } from '../../access/seeing-replies'
import type { DatabasePort } from '../../integrations/ports'
import { named } from '../named'
import type { EntryRow } from './entries'
import { isNew, isNewReply, repliesTo } from './new'

interface Asked {
  viewer: PersonId
  /** Null for all the viewer's circles. */
  circleId: CircleId | null
  now: Date
}

const isNewThing = KINDS_WITH_REPLIES.map(
  (kind) => `exists (select 1 from ${kind} where ${kind}.id = replied.${UNDER[kind]} and ${isNew(kind, '$1')})`,
).join(' or ')

/** The long rule stands here once, and each kind is found by its own index. */
const NEWEST = `
  select shown.id, replied.author_id, replied.reply_in, (${isNewThing}) as is_new
    from unnest($3::uuid[]) as shown (id) cross join lateral (
    select post.* from (${repliesTo('shown')}) post where ${hasRepliedIn('$2::uuid', '$1', '$4')}
     order by ${isNewReply('$2::uuid', '$1', '$4')} desc, post.reply_opens_at desc, post.id desc limit 1) replied`

/**
 * Who replied to each thing on a page, as far as the viewer may see: the last whose reply they haven't opened, or else the
 * last of all. So when something says that it is new, this is why.
 */
export async function whoReplied(
  db: DatabasePort,
  { viewer, circleId, now }: Asked,
  rows: Pick<EntryRow, 'id' | 'kind'>[],
): Promise<Map<EntryId, Pick<Entry, 'lastReply'>>> {
  const ids = await withReplies(db, { viewer, circleId, now }, rows)
  if (ids.length === 0) return new Map()
  const found = await db.query<{ id: EntryId; lastReply: NonNullable<Entry['lastReply']> }>(
    `select replied.id, json_build_object('from', ${named('author')}, 'circleId', reply_in, 'isThingNew', is_new) as "lastReply" from (${NEWEST}) replied
       join person author on author.id = replied.author_id`,
    [viewer, circleId, ids, now.toISOString()],
  )
  return new Map(found.map(({ id, lastReply }) => [id, { lastReply }]))
}

/**
 * Planning the long question takes Postgres far longer than answering it, and nobody has replied to most things. This one
 * goes by exactly what the viewer may find, as the long one does, and by nothing else.
 */
async function withReplies(
  db: DatabasePort,
  { viewer, circleId, now }: Asked,
  rows: Pick<EntryRow, 'id' | 'kind'>[],
): Promise<EntryId[]> {
  const ids = rows.filter(({ kind }) => KINDS_WITH_REPLIES.some((one) => one === kind)).map(({ id }) => id)
  if (ids.length === 0) return []
  const found = await db.query<{ id: EntryId }>(
    `select distinct coalesce(${KINDS_WITH_REPLIES.map((kind) => `post.${UNDER[kind]}`).join(', ')}) as id from post
      where (${KINDS_WITH_REPLIES.map((kind) => `post.${UNDER[kind]} = any($3::uuid[])`).join(' or ')})
        and ${hasRepliedIn('$2::uuid', '$1', '$4')}`,
    [viewer, circleId, ids, now.toISOString()],
  )
  return found.map(({ id }) => id)
}
