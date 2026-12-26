import { z } from 'zod'
import { CircleId } from './ids'
import { Name, Timestamp } from './models'

export const Closure = z.object({
  /** `yes`: they put or found nothing there. What only others know of never shows, so it says nothing about what is there. */
  needs: z.enum(['yes', 'name_and_proof']),
  /** For how many days it could be brought back. Null when it is never deleted by itself. */
  keptForDays: z.int().min(1).nullable(),
})
export type Closure = z.infer<typeof Closure>

/** One that they ran, and can bring back. */
export const ClosedCircle = z.object({ id: CircleId, name: Name, goneForGoodAt: Timestamp.nullable() })
export type ClosedCircle = z.infer<typeof ClosedCircle>
