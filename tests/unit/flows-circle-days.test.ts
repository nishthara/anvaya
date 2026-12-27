import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createCircle } from '../../web/src/flows/circle'
import { no, scripted, yes } from '../support/flows'

const post = (id: string) => ({ id, kind: 'post', from: { personId: 'raman', name: 'Appa' }, turn: null })
const list = (items: unknown[], next: string | null = null) => yes({ items, next })

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

function open(answers: object) {
  const people = { seeProfile: yes({ id: 'arjun' }), seeCircle: yes({ id: 'circle', members: [] }) }
  const backend = scripted({ ...people, ...answers })
  const flow = createCircle({ call: backend.call, circleId: 'circle' as never, everyMs: 1000 })
  const seen = () => {
    const now = flow.now()
    return now.show === 'ready' ? now.data : null
  }
  return { backend, flow, seen, ids: () => seen()?.timeline.map(({ entry }) => entry.id) }
}

it('finds a year or a month in a circle, stays with it, and shows everything again', async () => {
  const { flow, backend, seen, ids } = open({ seeCircleTimeline: list([post('p1')]) })
  const last = () => backend.asked.findLast(({ name }) => name === 'seeCircleTimeline')?.input
  await flow.open()
  expect(seen()).toMatchObject({ search: { by: 'arrived', on: null }, looking: 'nothing' })
  backend.answers.seeCircleTimeline = list([post('mango')], 'x')
  const finding = flow.find({ by: 'happened', on: { year: 1974, month: 6 } })
  expect([ids(), seen()?.looking]).toEqual([[], 'looking'])
  await finding
  const june = { circleId: 'circle', order: 'happened', from: '1974-06-01', to: '1974-06-30' }
  expect([ids(), seen()?.looking, last()]).toEqual([['mango'], 'nothing', june])
  await vi.advanceTimersByTimeAsync(1000)
  expect(last()).toEqual(june)
  backend.answers.seeCircleTimeline = no('offline')
  await flow.more()
  expect(last()).toEqual({ ...june, before: 'x' })
  await flow.find({ by: 'arrived', on: null })
  expect([ids(), seen()?.looking]).toEqual([[], 'failed'])
  backend.answers.seeCircleTimeline = list([post('p1')])
  await flow.open()
  expect([ids(), seen()?.looking, last()]).toEqual([['p1'], 'nothing', { circleId: 'circle', order: 'arrived' }])
  flow.close()
})
