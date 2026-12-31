import type { CircleId, HasReplies } from '@anvaya/shared'
import { NEWS_EVERY_MS, phone, useFlow } from './hooks'
import { createReplies } from './replies'
import { createReplying } from './replying'

/** What is said under a post, a letter or a memory in one circle. Give the part a `key` with both ids. */
export const useReplies = (to: HasReplies, circleId: CircleId) =>
  useFlow((call) => createReplies(call, to, circleId, NEWS_EVERY_MS))
export const useReplying = (to: HasReplies, circleId: CircleId) =>
  useFlow((call) => createReplying({ call, to, circleId, ...phone }))
