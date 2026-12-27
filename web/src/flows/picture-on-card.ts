import type { Entry, MediaId } from '@anvaya/shared'

export interface PictureOnCard {
  /** For `useFile`, once the card can be seen. */
  id: MediaId
  /** How many more pictures the post has. */
  others: number
}

/** The first picture of a post that is open to everybody it is shared with. Null for anything else: then the words do. */
export function pictureOnCard({ post }: Pick<Entry, 'post'>): PictureOnCard | null {
  if (!post || (post.check && post.check.status !== 'fine')) return null
  if (post.waits?.length || post.takenDown?.length) return null
  const pictures = post.media.filter(({ kind, status }) => kind === 'picture' && status !== 'refused')
  const [first] = pictures
  return first ? { id: first.id, others: pictures.length - 1 } : null
}

/** They have asked their phone to load less. Not every browser says so. */
export const savesData = (): boolean =>
  (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true
