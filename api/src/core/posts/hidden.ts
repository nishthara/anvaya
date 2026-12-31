import type { CircleId, HasReplies, PostId } from '@anvaya/shared'
import { hasChildWhoWent } from '../../access/children-here'
import { marksIn, maySeeThing } from '../../access/seeing-memories'
import type { DatabasePort } from '../../integrations/ports'

/**
 * While a child is there, `maySeeReply` asks who sees them. When the profile has gone, that is written down once, here for
 * a reply that comes later: whoever can't see what the memory has for a child. A profile that is just going waits for
 * this reply, or this waits until it has gone.
 */
export async function keepFromWhoSeesNoChild(
  tx: DatabasePort,
  { replyId, circleId, to, now }: { replyId: PostId; circleId: CircleId; to: HasReplies; now: Date },
): Promise<void> {
  // Whoever sees a post for a child sees the child.
  if (to.kind === 'post') return
  await tx.query(
    `select 1 from child where mark_of(id) in (select unnest(was_for) from post where post.id = $1)
      order by id for key share`,
    [replyId],
  )
  // Whoever sees a letter for a child sees the child, and it is kept from the others itself.
  if (to.kind === 'letter') return
  await tx.query(
    `insert into kept_from (post_id, coming_id)
     select $1, beside.coming_id from circle_member beside
      where beside.circle_id = $2 and exists (
          select 1 from post reply where reply.id = $1 and ${hasChildWhoWent('reply.was_for')})
        and exists (${marksIn('$3', `not ${maySeeThing('beside.person_id', '$4')}`)})`,
    [replyId, circleId, to.id, now.toISOString()],
  )
}
