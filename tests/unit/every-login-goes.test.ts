import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooManyTries } from '../../api/src/integrations/ports'
import { createLogins } from '../../api/src/integrations/supabase/logins'

const MINUTE = 60_000
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** Supabase with this many logins. `refuse` throws for those that can't go just now. */
function keeps(count: number, refuse: (id: string, asked: number) => void | Promise<void>) {
  const there = new Set(Array.from({ length: count }, (_, n) => `login-${String(n)}`))
  const tries: { id: string; at: number }[] = []
  const began = performance.now()
  const logins = createLogins(async (method, path) => {
    if (method === 'GET') return { users: [...there].slice(0, 1000).map((id) => ({ id })) }
    const id = path.split('/').at(-1) ?? ''
    tries.push({ id, at: performance.now() - began })
    await refuse(id, tries.length)
    there.delete(id)
    return {}
  })
  /** What it ended with, and after how long. */
  const ends = async () => {
    let tookMs = 0
    const ended = logins
      .removeAll()
      .then(
        () => 'well',
        (error: unknown) => (error as Error).message,
      )
      .finally(() => (tookMs = performance.now() - began))
    await vi.runAllTimersAsync()
    return { how: await ended, tookMs }
  }
  return { there, tries, ends }
}

it('goes on with the others when one can’t go, and tries that one again after them', async () => {
  let isDown = true
  const { there, tries, ends } = keeps(175, (id) => {
    if (id !== 'login-3' || !isDown) return
    isDown = false
    throw new Error('Supabase answered 500')
  })
  expect((await ends()).how).toBe('well')
  expect(there.size).toBe(0)
  expect(tries).toHaveLength(176)
  expect(tries.at(-1)?.id).toBe('login-3')
  // Not in the same moment.
  expect((tries.at(-1)?.at ?? 0) - (tries.at(-2)?.at ?? 0)).toBeGreaterThanOrEqual(1000)
})

it('is wrong when one stays, after a few tries and with all others gone', async () => {
  const { there, tries, ends } = keeps(20, (id) => {
    if (id === 'login-0') throw new Error('Supabase answered 500')
  })
  const { how, tookMs } = await ends()
  expect(how).toBe('Supabase answered 500')
  expect([...there]).toEqual(['login-0'])
  const again = tries.filter(({ id }) => id === 'login-0').length
  expect(again).toBeGreaterThan(2)
  expect(again).toBeLessThan(8)
  expect(tookMs).toBeLessThan(MINUTE)
})

it('asks for nothing more for a while when Supabase says that it was too many', async () => {
  let freeAt = 0
  let inVain = 0
  const { there, tries, ends } = keeps(90, (_id, asked) => {
    if (performance.now() < freeAt) inVain += 1
    else if (asked % 31 !== 0) return
    else freeAt = performance.now() + 25_000
    throw new TooManyTries('Supabase')
  })
  expect((await ends()).how).toBe('well')
  expect(there.size).toBe(0)
  expect(inVain).toBeLessThan(5)
  expect(tries.length).toBeLessThan(100)
})

it('gives up when it is always too many', async () => {
  const { there, tries, ends } = keeps(175, () => {
    throw new TooManyTries('Supabase')
  })
  const { how, tookMs } = await ends()
  expect(how).toBe('Supabase has had too many tries')
  expect(there.size).toBe(175)
  expect(tries.length).toBeLessThan(8)
  expect(tookMs).toBeLessThan(2 * MINUTE)
})

it.each(['refuses each', 'lets each go'])('ends in time when every answer takes 15 seconds and %s', async (what) => {
  const { there, ends } = keeps(175, async () => {
    await new Promise((resolve) => setTimeout(resolve, 15_000))
    if (what === 'refuses each') throw new Error('Supabase could not be reached')
  })
  const { how, tookMs } = await ends()
  expect(how).not.toBe('well')
  expect(there.size).toBeGreaterThan(0)
  expect(tookMs).toBeLessThan(9 * MINUTE)
})

it('asks only once about one that stays although Supabase says it is gone', async () => {
  const { there, tries, ends } = keeps(2, (id) => {
    if (id === 'login-1') setTimeout(() => void there.add(id), 0)
  })
  expect((await ends()).how).toBe('well')
  expect(tries).toHaveLength(2)
})
