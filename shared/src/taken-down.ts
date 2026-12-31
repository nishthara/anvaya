import { z } from 'zod'
import { CircleId, TakenDownId } from './ids'
import { Media, Named, Timestamp } from './models'

/** What can be taken down. A `turn` only when a photo, a film or a page came with it: one without is `not_found`. */
export const CanBeTakenDown = z.object({ kind: z.enum(['post', 'memory', 'turn']), id: z.uuid() })
export type CanBeTakenDown = z.infer<typeof CanBeTakenDown>

/** For whoever took something down or out. There is no copy of it, only what it was and whose. */
export const TakenDown = z.object({
  id: TakenDownId,
  kind: CanBeTakenDown.shape.kind,
  /** A reply to a post, a letter or a memory. Its kind is `post`, and it stands there again by itself after a yes. */
  isReply: z.boolean(),
  /** Of a `turn`: what it was. `side` is what somebody added to a story. Left out for anything else. */
  said: z.enum(['question', 'story', 'side', 'reply']).optional(),
  circleId: CircleId,
  author: Named,
  takenAt: Timestamp,
  /** Its author asks whether it may come back. Nobody has to answer. */
  isAskedFor: z.boolean(),
  /** They can see it once more before they decide. Never says why not. */
  mayOpen: z.boolean(),
  /** An admin has looked at it since, and its author may share it there again. */
  adminsLetItBack: z.boolean(),
})
export type TakenDown = z.infer<typeof TakenDown>

/** What somebody took out, as it was then: what it says, and the files in it. Nothing else that is in a memory. */
export const OpenedAgain = z.object({ text: z.string().nullable(), media: z.array(Media) })
export type OpenedAgain = z.infer<typeof OpenedAgain>
