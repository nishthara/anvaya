import { expect, it } from 'vitest'
import { dearest } from '../../scripts/live-costs.js'

const cost = (id: string, times: number, ran: number) => ({ id, times, planned: 0, ran, jit: 0, rows: times, read: 0 })

it('takes off what was there before this live test', () => {
  const before = [cost('1', 100, 5000), cost('2', 7, 70)]
  const after = [cost('1', 110, 6000), cost('2', 7, 70), cost('3', 1, 20)]
  expect(dearest(before, after, new Set())).toEqual([cost('1', 10, 1000), cost('3', 1, 20)])
})

it('counts from nothing when Postgres began to count anew meanwhile', () => {
  expect(dearest([cost('1', 100, 5000)], [cost('1', 3, 30)], new Set())).toEqual([cost('1', 3, 30)])
})

it('tells only the dearest, and those that were seen at work', () => {
  const after = Array.from({ length: 60 }, (_, i) => cost(String(i), 1, 1000 - i))
  const told = dearest([], after, new Set(['50', '999']))
  expect(told.map(({ id }) => id)).toEqual([...Array.from({ length: 15 }, (_, i) => String(i)), '50'])
  expect(dearest([], after, new Set(after.map(({ id }) => id)))).toHaveLength(25)
})
