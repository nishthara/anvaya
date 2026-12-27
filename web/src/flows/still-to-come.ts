import { isStillToCome } from '@anvaya/shared'
import type { Happened } from '@anvaya/shared'

/** Whether a day may be when something happened. Not knowing it is fine. */
export const hasBeen = (happened: Happened | null): boolean => happened === null || !isStillToCome(happened)
