import { basename } from 'node:path'

/**
 * Seconds on GitHub of the tests with a real Postgres that take long: the middle of the times in the 14 runs that passed on
 * 31 December 2026. The rest take a few each. A slow machine needs up to half as long again. These try a stop at every
 * place, so they grow with the app. Three run beside each other, and each takes half as long again as it would with short
 * ones.
 */
const LONG: Record<string, number> = {
  'lock-order-accounts.test.ts': 411,
  'lock-order-replies.test.ts': 402,
  'gone-at-once.test.ts': 350,
  'lock-order-posts.test.ts': 349,
  'lock-order-circles.test.ts': 335,
  'lock-order-closing-circles.test.ts': 313,
  'lock-order-stories.test.ts': 291,
  'lock-order-story-photos.test.ts': 268, // Measured only once by then, on a slow day.
  'lock-order-children.test.ts': 262,
  'lock-order-taken-down.test.ts': 240,
  'lock-order-a-no.test.ts': 237,
  'lock-order-joining.test.ts': 227,
  'newcomer-attacks-at-once.test.ts': 222,
  'pairs-for-a-child.test.ts': 216,
  'lock-order-gatherings.test.ts': 206,
  'lock-order-others.test.ts': 198,
  'lock-order-parents.test.ts': 124,
  'child-cases-wait-at-once.test.ts': 118,
  'disputes-attacks.test.ts': 117,
  'gatherings-attacked.test.ts': 110,
  'lock-order-letters.test.ts': 105,
  'bringing-back-attacks.test.ts': 70,
  'admins-at-once.test.ts': 66,
  'closed-files-at-once.test.ts': 60,
  'only-a-reply-at-once.test.ts': 50,
  'lock-order-home.test.ts': 47,
  'closing-attacks-at-once.test.ts': 46,
  'limits-on-waiting.test.ts': 44,
  'lock-order-letter-replies.test.ts': 40,
  'goes-first.test.ts': 36,
  'just-me-at-once.test.ts': 33,
  'whose-child-circle-goes.test.ts': 33,
  'lock-order-let-back.test.ts': 32,
  'tags-at-once.test.ts': 29,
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
