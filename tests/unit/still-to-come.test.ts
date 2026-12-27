import { isStillToCome } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createNewMemory, isReadyToKeep } from '../../web/src/flows/new-memory'
import { scripted, yes } from '../support/flows'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

it.each([
  [{ year: 2026 }, false],
  [{ year: 2026, month: 12, day: 27 }, false],
  // It has already begun further east.
  [{ year: 2026, month: 12, day: 28 }, false],
  [{ year: 2026, month: 12, day: 29 }, true],
  [{ year: 2027 }, true],
  [{ year: 2062, month: 1 }, true],
])('%j is still to come: %s', (day, expected) => {
  expect(isStillToCome(day)).toBe(expected)
})

it('a new memory isn’t kept with a year still to come', async () => {
  const { call, asked } = scripted({ createMemory: yes({ id: 'beach' }) })
  const flow = createNewMemory({ call, put: () => Promise.resolve(true) })
  const isReady = () => {
    const now = flow.now()
    return now.show === 'writing' && isReadyToKeep(now)
  }
  flow.call('The beach')
  flow.happenedIn({ year: 2062 })
  expect(isReady()).toBe(false)
  await flow.keep()
  expect(asked).toEqual([])
  flow.happenedIn({ year: 1962 })
  expect(isReady()).toBe(true)
  await flow.keep()
  expect(flow.now()).toEqual({ show: 'kept', memoryId: 'beach' })
})
