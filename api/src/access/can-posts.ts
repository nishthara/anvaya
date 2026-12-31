import { PostId } from '@anvaya/shared'
import type { PersonId } from '@anvaya/shared'
import type { Asked } from './can'
import { maySeePost } from './seeing-posts'
import { maySeeReply } from './seeing-replies'

/** The rules of can() for posts and for replies, which are posts of another kind. */
export async function isShownPost({ db }: Asked, personId: PersonId, postId: string): Promise<boolean> {
  if (!PostId.safeParse(postId).success) return false
  return (
    (await db.query(`select 1 from post where post.id = $1 and ${maySeePost('$2')}`, [postId, personId])).length > 0
  )
}

export async function isShownReply({ db, now }: Asked, personId: PersonId, replyId: string): Promise<boolean> {
  if (!PostId.safeParse(replyId).success) return false
  return (
    (
      await db.query(`select 1 from post where post.id = $1 and ${maySeeReply('$2', '$3')}`, [
        replyId,
        personId,
        now.toISOString(),
      ])
    ).length > 0
  )
}

/** A reply stays as it was sent, and where. */
export async function mayChangePost(asked: Asked, personId: PersonId, postId: string): Promise<boolean> {
  if (!(await isAuthor(asked, personId, postId))) return false
  return (await asked.db.query('select 1 from post where id = $1 and reply_in is null', [postId])).length > 0
}

/** Stays true after leaving every circle it is in. */
export async function isAuthor({ db }: Asked, personId: PersonId, postId: string): Promise<boolean> {
  if (!PostId.safeParse(postId).success) return false
  return (await db.query('select 1 from post where id = $1 and author_id = $2', [postId, personId])).length > 0
}
