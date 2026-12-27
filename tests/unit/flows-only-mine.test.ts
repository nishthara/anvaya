import { expect, it, vi } from 'vitest'
import { createOnlyMine } from '../../web/src/flows/only-mine'
import { no, scripted, yes } from '../support/flows'

const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`
const mine = { id: 'arjun', personId: 'arjun', name: 'Arjun' }
const post = (day: number) => ({
  id: `post ${String(day)}`,
  author: mine,
  media: [],
  happened: null,
  createdAt: at(day),
})
const memory = (day: number) => ({ id: `memory ${String(day)}`, owner: mine, happened: null, createdAt: at(day) })
const list = (items: unknown[], next: string | null = null) => yes({ items, next })

function open(answers: object) {
  const backend = scripted({ seeProfile: yes(mine), ...answers })
  const flow = createOnlyMine(backend.call, 10_000)
  const seen = () => {
    const now = flow.now()
    return now.show === 'ready' ? [...now.data.timeline.map(({ entry }) => entry.id), now.data.more] : now.show
  }
  return { backend, flow, seen }
}

it('shows only what nobody else sees, posts and memories by the day they were made', async () => {
  const { backend, flow, seen } = open({ seePosts: list([post(20), post(8)]), seeMemories: list([memory(12)]) })
  await flow.open()
  expect(seen()).toEqual(['post 20', 'memory 12', 'post 8', 'none'])
  const asked = backend.asked.filter(({ name }) => name !== 'seeProfile').map(({ input }) => input)
  expect(asked).toEqual([{ private: true }, { private: true }])
  flow.close()
})

it('never leaves a gap that something pushes into later', async () => {
  const { backend, flow, seen } = open({
    seePosts: list([post(20), post(18)], 'older posts'),
    seeMemories: list([memory(19), memory(3)]),
  })
  await flow.open()
  // There may be posts between the 18th and the 3rd.
  expect(seen()).toEqual(['post 20', 'memory 19', 'post 18', 'there'])
  backend.answers.seePosts = no('offline')
  await flow.more()
  expect(seen()).toEqual(['post 20', 'memory 19', 'post 18', 'failed'])
  backend.answers.seePosts = list([post(9), post(1)])
  await flow.more()
  expect(backend.asked.at(-1)?.input).toEqual({ private: true, before: 'older posts' })
  expect(seen()).toEqual(['post 20', 'memory 19', 'post 18', 'post 9', 'memory 3', 'post 1', 'none'])
  expect(backend.times('seeMemories')).toBe(1)
  flow.close()
})

it('shows nothing at all while one of the two is missing', async () => {
  const { flow, seen } = open({ seePosts: list([post(20)]), seeMemories: no('offline') })
  await flow.open()
  expect(seen()).toBe('offline')
  flow.close()
})

it('no longer shows what they have shared from another phone, without a tap', async () => {
  vi.useFakeTimers()
  const { backend, flow, seen } = open({ seePosts: list([post(20), post(8)]), seeMemories: list([memory(12)]) })
  await flow.open()
  // Nothing rings for what somebody does themselves.
  backend.answers.seePosts = list([post(8)])
  await vi.advanceTimersByTimeAsync(10_000)
  expect(seen()).toEqual(['memory 12', 'post 8', 'none'])
  flow.close()
  vi.useRealTimers()
})
