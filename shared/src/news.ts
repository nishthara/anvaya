import { z } from 'zod'
import { CircleId, ThreadId, TurnId } from './ids'
import { ForChild, Named, Timestamp } from './models'
import { Name } from './name'

/** Something said that is new to whoever is looking. */
export const NewsItem = z.object({
  kind: z.enum(['question', 'story', 'reply']),
  circleId: CircleId,
  circleName: Name,
  threadId: ThreadId,
  /** As on a thread. */
  sideOf: ThreadId.optional(),
  turnId: TurnId,
  /** By the name this person calls them, such as "Appa". */
  from: Named,
  /** Of a question that they asked for a child of theirs. */
  forChild: ForChild.optional(),
  /** Only a story, side or reply that was typed, so there is nothing to listen to. Left out for a recording and a question. */
  isWritten: z.literal(true).optional(),
  /** When it reached the person looking, as on their timeline. */
  arrivedAt: Timestamp,
})
export type NewsItem = z.infer<typeof NewsItem>
