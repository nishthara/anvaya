import type { CircleId, Entry, EntryId, PersonId } from '@anvaya/shared'
import { hasRepliedIn, KINDS_WITH_REPLIES, UNDER } from '../../access/seeing-replies'
import type { HasReplies } from '../../access/seeing-replies'
import type { DatabasePort } from '../../integrations/ports'
import { named } from '../named'
import type { EntryRow } from './entries'
import { isNew, isNewReply } from './new'

interface Asked {
  viewer: PersonId
  /** Null for all the viewer's circles. */
  circleId: CircleId | null
}

const newest = (kind: HasReplies) => `
  select shown.id, replied.*, exists (select 1 from ${kind} where ${kind}.id = shown.id and ${isNew(kind, '$1')}) as is_new
    from unnest($3::uuid[]) as shown (id) cross join lateral (
    select post.author_id, post.reply_in from post
     where post.${UNDER[kind]} = shown.id and ${hasRepliedIn('$2::uuid', '$1')}
     order by ${isNewReply('$2::uuid', '$1')} desc, post.reply_opens_at desc, post.id desc limit 1) replied`

/**
 * Who replied to each thing on a page, as far as the viewer may see: the last whose reply they haven't opened, or else the
 * last of all. So when something says that it is new, this is why.
 */
export async function whoReplied(
  db: DatabasePort,
  { viewer, circleId }: Asked,
  rows: Pick<EntryRow, 'id'>[],
): Promise<Map<EntryId, Pick<Entry, 'lastReply'>>> {
  if (rows.length === 0) return new Map()
  const found = await db.query<{ id: EntryId; lastReply: NonNullable<Entry['lastReply']> }>(
    `select replied.id, json_build_object('from', ${named('author')}, 'circleId', reply_in, 'isThingNew', is_new) as "lastReply" from (${KINDS_WITH_REPLIES.map(newest).join(' union all ')}) replied
       join person author on author.id = replied.author_id`,
    [viewer, circleId, rows.map(({ id }) => id)],
  )
  return new Map(found.map(({ id, lastReply }) => [id, { lastReply }]))
}
