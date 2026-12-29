import { setTimeout as sleep } from 'node:timers/promises'

export interface Patience {
  forMs: number
  everyMs: number
}

/**
 * Looks again and again until it is there. A look that has begun may end, however long it takes: it can be a hundred
 * questions, and only what it finds counts. The last one begins once the time is over, so whatever came in time is seen.
 */
export async function patiently<Found>(look: () => Promise<Found>, { forMs, everyMs }: Patience): Promise<Found> {
  const ends = performance.now() + forMs
  for (;;) {
    const isLast = performance.now() >= ends
    try {
      return await look()
    } catch (error) {
      if (isLast) throw error
      await sleep(Math.min(everyMs, Math.max(0, Math.ceil(ends - performance.now()))))
    }
  }
}
