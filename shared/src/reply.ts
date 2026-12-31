import { z } from 'zod'
import { CircleId, PostId } from './ids'
import { Media, Named, Timestamp } from './models'
import { Check } from './safety'
import { DownHere } from './taken-down'

/** What somebody can reply to. */
export const HasReplies = z.object({ kind: z.enum(['post', 'memory', 'letter']), id: z.uuid() })
export type HasReplies = z.infer<typeof HasReplies>

/**
 * Something small under a post, a memory or a letter, in one circle. Whoever is in that circle and can see there what it stands
 * under can see it. It is reported, taken out and deleted as a post, with its id, and can't be changed or shared.
 */
export const Reply = z.object({
  id: PostId,
  circleId: CircleId,
  author: Named,
  text: z.string().nullable(),
  /** A recording first, then photos, films and pages as they were chosen. */
  media: z.array(Media),
  /** When it came to the others, or will. They stand in this order. */
  at: Timestamp,
  /** Nobody else can see it before then, and it can still be deleted. Left out for everyone but its author. */
  opensAt: Timestamp.optional(),
  /** Somebody took it out. Left out for everyone but its author, and when there is nothing to say. */
  takenDown: z.array(DownHere).optional(),
  check: Check.optional(),
})
export type Reply = z.infer<typeof Reply>
