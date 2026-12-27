import { z } from 'zod'
import { LetterId, MemoryId, MediaId, PostId, ThreadId, TurnId } from './ids'
import { Letter } from './letter'
import { Media, Timestamp } from './models'
import { MemoryCard, Post } from './timeline'

/** Something to put in a memory. `media` is the owner's own file, which then belongs to the memory. */
export const Put = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('post'), id: PostId }),
  z.object({ kind: z.literal('turn'), id: TurnId }),
  z.object({ kind: z.literal('letter'), id: LetterId }),
  z.object({ kind: z.literal('media'), id: MediaId }),
])
export type Put = z.infer<typeof Put>

/** What somebody can add to their Just me. */
export const AddedThing = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('post'), id: PostId }),
  z.object({ kind: z.literal('turn'), id: TurnId }),
  z.object({ kind: z.literal('letter'), id: LetterId }),
  z.object({ kind: z.literal('memory'), id: MemoryId }),
])
export type AddedThing = z.infer<typeof AddedThing>

/** The same as when it is opened by itself. All but the one it is are null. */
export const Thing = z.object({
  kind: z.enum(['post', 'turn', 'letter', 'media']),
  id: z.uuid(),
  post: Post.nullable(),
  turn: z.object({ threadId: ThreadId, turnId: TurnId }).nullable(),
  letter: Letter.nullable(),
  media: Media.nullable(),
})
export type Thing = z.infer<typeof Thing>

export const Memory = MemoryCard.extend({
  /** Only what the person looking could open by itself, or what the owner put straight into it. */
  things: z.array(Thing),
  /** The owner can see something here that the person looking can't. Never says what, or how much. Says nothing of what was made for a child. */
  someForOthers: z.boolean(),
  /** Its owner has changed it since they made it. */
  changed: z.boolean(),
  /** What `changeMemory` has to be given back. Null for everyone but its owner. */
  changedAt: Timestamp.nullable(),
})
export type Memory = z.infer<typeof Memory>
