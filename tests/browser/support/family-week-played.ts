import { expect, it } from 'vitest'
import { livesAWeek } from './family-week'
import type { Chapter } from './family-week'

/**
 * One test for each chapter. Each goes on where the one before ended, so after the first that fails there are no more.
 * `before` is what has to have happened, and is played as well: nothing is made up behind the family's back.
 */
export function playsChapters(chapters: Chapter[], { before = [] }: { before?: Chapter[] } = {}): void {
  const week = livesAWeek()
  let ended = 0
  it.each([...before, ...chapters].map((chapter, n) => ({ n, ...chapter })))(
    '$title',
    async ({ n, title, plays }) => {
      expect(ended, 'The chapter before did not end').toBe(n)
      const now = week()
      try {
        await plays(now)
      } catch (error) {
        await now.photo(`failed ${title}`)
        throw new Error(`While "${now.line()}": ${(error as Error).message}`, { cause: error })
      }
      if (n >= before.length) await now.photo(title)
      ended = n + 1
    },
    180_000,
  )
}
