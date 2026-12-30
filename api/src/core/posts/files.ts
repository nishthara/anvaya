import type { MediaId, PostId } from '@anvaya/shared'
import type { DatabasePort } from '../../integrations/ports'

export async function addMedia(tx: DatabasePort, postId: PostId, mediaIds: MediaId[]): Promise<void> {
  await tx.query(
    `insert into post_media (post_id, media_id, place)
     select $1, chosen.id, chosen.place - 1 from unnest($2::uuid[]) with ordinality as chosen (id, place)`,
    [postId, mediaIds],
  )
}
