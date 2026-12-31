import { basename } from 'node:path'

/**
 * Seconds on GitHub of the tests with a real Postgres that take long, on 26 December 2026. The rest take a few each.
 * These try a stop at every place, so they grow with the app. Three run beside each other, and each takes half as long again
 * as it would with short ones.
 */
const LONG: Record<string, number> = {
  'gone-at-once.test.ts': 381,
  'lock-order-accounts.test.ts': 313,
  'lock-order-stories.test.ts': 290,
  'pairs-for-a-child.test.ts': 280,
  'lock-order-gatherings.test.ts': 232,
  'lock-order-joining.test.ts': 231,
  'lock-order-posts.test.ts': 228,
  'lock-order-circles.test.ts': 216,
  'lock-order-closing-circles.test.ts': 216,
  'lock-order-children.test.ts': 210,
  'lock-order-others.test.ts': 203,
  'lock-order-a-no.test.ts': 200, // As the others with as many pairs, not yet measured there.
  'lock-order-replies.test.ts': 180, // As the others with as many pairs, not yet measured there.
  'newcomer-attacks-at-once.test.ts': 147,
  'lock-order-taken-down.test.ts': 145,
  'gatherings-attacked.test.ts': 143,
  'lock-order-parents.test.ts': 140,
  'lock-order-story-photos.test.ts': 140, // Half of its time there on a slow day, as with the children.
  'disputes-attacks.test.ts': 138,
  'lock-order-letters.test.ts': 105, // From its time here, not yet measured there.
  'child-cases-wait-at-once.test.ts': 98,
  'only-a-reply-at-once.test.ts': 64,
  'admins-at-once.test.ts': 53,
  'closed-files-at-once.test.ts': 38,
  'tags-at-once.test.ts': 33,
  'whose-child-circle-goes.test.ts': 30, // From its time beside others here, not yet measured there.
  'lock-order-let-back.test.ts': 21,
}
const SHORT = 5

export const secondsOf = (path: string) => LONG[basename(path)] ?? SHORT

/** The longest first. A part runs several files beside each other, and a long one that starts last keeps it waiting. */
export const longestFirst = (paths: string[], seconds = secondsOf) =>
  paths.toSorted((a, b) => seconds(b) - seconds(a) || (a < b ? -1 : 1))

/** Every path in exactly one part, the longest first, each to the part with the least to do. */
export function partsOf(paths: string[], count: number, seconds = secondsOf): string[][] {
  const parts = Array.from({ length: count }, () => ({ seconds: 0, paths: [] as string[] }))
  for (const path of longestFirst(paths, seconds)) {
    const least = parts.reduce((one, other) => (other.seconds < one.seconds ? other : one))
    least.paths.push(path)
    least.seconds += seconds(path)
  }
  return parts.map((part) => part.paths)
}

/** The long ones that there are, the longest first, for the test that none has another name by now. */
export const LONG_ONES = Object.keys(LONG)
