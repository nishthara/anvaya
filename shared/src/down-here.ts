import { z } from 'zod'
import { CircleId, TakenDownId } from './ids'

/**
 * For its author alone: somebody would rather not have it in this circle. It is the same whoever that was, and whatever
 * their reason. It is no report.
 */
export const DownHere = z.object({
  id: TakenDownId,
  circleId: CircleId,
  /** They can share it there again now. */
  mayReturn: z.boolean(),
  hasAsked: z.boolean(),
  /** After `closed` it stays down, unless whoever took it down says yes. */
  admins: z.enum(['not_asked', 'waiting', 'closed', 'ended']),
})
export type DownHere = z.infer<typeof DownHere>
