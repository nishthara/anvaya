import type { AddedThing } from '@anvaya/shared'
import { NEWS_EVERY_MS, useFlow } from './hooks'
import { createAdding } from './just-me'
import { createTimeline } from './timeline'

/** The page that only they see: what is theirs alone, and what they added. */
export const useJustMe = () => useFlow((call) => createTimeline({ call, everyMs: NEWS_EVERY_MS, justMe: true }))
/** The button on one thing. Give what has it a `key` with its id. */
export const useAdding = (what: AddedThing, isIn: boolean) => useFlow((call) => createAdding(call, what, isIn))
