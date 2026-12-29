import { setTimeout as sleep } from 'node:timers/promises'

export interface Patience {
  forMs: number
  everyMs: number
}

/**
 * Looks again and again until it is there. A look that has begun may end, however long it takes: it can be a hundred
 * questions, and only what it finds counts. The last one has to begin in time.
 */
export async function patiently<Found>(look: () => Promise<Found>, { forMs, everyMs }: Patience): Promise<Found> {
  const ends = performance.now() + forMs
  for (;;) {
    try {
      return await look()
    } catch (error) {
      if (performance.now() + everyMs > ends) throw error
      await sleep(everyMs)
    }
  }
}
