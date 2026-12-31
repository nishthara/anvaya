import type { CircleId, MediaId, PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../../integrations/ports'

/** Whatever goes and takes its replies along. */
type Going =
  { postId: string } | { memoryId: string } | { letterIds: string[] } | { circleId: CircleId } | { thingsOf: PersonId }

function whichOf(going: Going): [string, string | string[]] {
  if ('postId' in going) return ['reply.under_post = $1', going.postId]
  if ('memoryId' in going) return ['reply.under_memory = $1', going.memoryId]
  if ('letterIds' in going) return ['reply.under_letter = any($1::uuid[])', going.letterIds]
  if ('circleId' in going) return ['reply.reply_in = $1', going.circleId]
  const theirs = `(reply.under_post in (select id from post where author_id = $1)
    or reply.under_memory in (select id from memory where owner_id = $1))`
  return [theirs, going.thingsOf]
}

/** The files of all replies that go with it, whoever sent them. Asked before it goes, because afterwards nothing names them. */
export async function filesOfReplies(tx: DatabasePort, going: Going): Promise<MediaId[]> {
  const [which, id] = whichOf(going)
  const files = await tx.query<{ id: MediaId }>(
    `select media_id as id from post_media join post reply on reply.id = post_id where ${which} order by media_id`,
    [id],
  )
  return files.map((file) => file.id)
}
