import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createParentRequests } from '../../web/src/flows/parent-requests'
import { no, scripted, yes } from '../support/flows'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('a request is found by itself after a short break in the connection, and then nobody asks over and over', async () => {
  const backend = scripted({ seeParentRequests: no('offline') })
  const flow = createParentRequests(backend.call)
  await flow.open()
  expect(flow.now()).toEqual({ show: 'offline' })

  backend.answers.seeParentRequests = yes({ items: [{ childId: 'kuttima', name: 'Kuttima' }], next: null })
  await vi.advanceTimersByTimeAsync(10_000)
  expect(flow.now()).toMatchObject({ show: 'ready', data: { requests: [{ childId: 'kuttima' }] } })

  await vi.advanceTimersByTimeAsync(600_000)
  expect(backend.times('seeParentRequests')).toBe(2)
  flow.close()
})
