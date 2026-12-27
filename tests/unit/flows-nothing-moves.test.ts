import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hold } from '../../web/src/flows/held'
import type { PageState } from '../../web/src/flows/page'
import { restsWhenMoved } from '../../web/src/flows/second-tap'
import { createStill } from '../../web/src/flows/still'
import { createTakenDown } from '../../web/src/flows/taking-down'
import { createWhoseChild } from '../../web/src/flows/whose-child'
import { scripted, yes } from '../support/flows'

const list = (...ids: string[]) => yes({ items: ids.map((id) => ({ id })), next: null })
const settled = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('lines that stay until the list is opened again', () => {
  const places = (still: ReturnType<typeof createStill<{ id: string }>>, ...ids: string[]) =>
    still(ids.map((id) => ({ id }))).map(({ id, isOver }) => (isOver ? `(${id})` : id))

  it('keep their place when one goes, and others may still come', () => {
    const still = createStill<{ id: string }>()
    expect(places(still, 'c', 'b', 'a')).toEqual(['c', 'b', 'a'])
    expect(places(still, 'b', 'a')).toEqual(['(c)', 'b', 'a'])
    expect(places(still, 'b')).toEqual(['(c)', 'b', '(a)'])
    expect(places(still, 'd', 'b')).toEqual(['d', '(c)', 'b', '(a)'])
    expect(places(still)).toEqual(['(d)', '(c)', '(b)', '(a)'])
    expect(places(still, 'c')).toEqual(['(d)', 'c', '(b)', '(a)'])
  })
})

it('what they took out stays in its place when the live line looks again before the first tap', async () => {
  const { call, answers, asked } = scripted({ seeTakenDown: list('old shoes', 'new shoes'), letItBack: yes({}) })
  const flow = createTakenDown(call)
  await flow.open()
  // Let back on another phone. The first answer of the live line makes every open list ask again.
  answers.seeTakenDown = list('new shoes')
  flow.kept.look(false)
  await settled()
  expect(flow.now()).toMatchObject({
    data: {
      things: [
        { id: 'old shoes', isOver: true },
        { id: 'new shoes', isOver: false },
      ],
      // Nothing has moved, so nothing has to rest.
      isResting: false,
    },
  })
  expect(await flow.letItBack('old shoes' as never)).toBe(false)
  expect(asked.map(({ name }) => name)).not.toContain('letItBack')
})

it('what they took out rests for a moment when something new pushes its lines down', async () => {
  const { call, answers, times } = scripted({ seeTakenDown: list('shoes'), letItBack: yes({}) })
  const flow = createTakenDown(call)
  await flow.open()
  answers.seeTakenDown = list('ball', 'shoes')
  flow.kept.look(false)
  await settled()
  expect(flow.now()).toMatchObject({
    data: { things: [{ id: 'ball' }, { id: 'shoes' }], doing: 'nothing', isResting: true },
  })
  expect(await flow.letItBack('ball' as never)).toBe(false)
  expect(times('letItBack')).toBe(0)
  await vi.advanceTimersByTimeAsync(500)
  expect(flow.now()).toMatchObject({ data: { isResting: false } })
})

describe('a list whose lines may not stay', () => {
  const page = (...ids: string[]): PageState<string[]> => ({ show: 'ready', data: ids })

  it('rests for a moment when a line stands elsewhere now, but not when another comes at the end', async () => {
    const seen = hold<PageState<string[]>>({ show: 'loading' })
    const rests = restsWhenMoved(seen, (ids) => ids)
    const says = (state: PageState<string[]>) => {
      seen.set(state)
      return rests.now()
    }
    expect(says(page('a', 'b'))).toBe(false)
    expect(says(page('a', 'b', 'c'))).toBe(false)
    expect(says(page('b', 'c'))).toBe(true)
    await vi.advanceTimersByTimeAsync(499)
    expect(rests.now()).toBe(true)
    await vi.advanceTimersByTimeAsync(1)
    expect(rests.now()).toBe(false)
    expect(says(page('c', 'b'))).toBe(true)
    await vi.advanceTimersByTimeAsync(500)
    expect(says(page('new', 'c', 'b'))).toBe(true)
    await vi.advanceTimersByTimeAsync(500)
    expect(says(page())).toBe(false)
    expect(says(page('the first one'))).toBe(true)
    await vi.advanceTimersByTimeAsync(500)
    expect(says({ show: 'loading' })).toBe(false)
    expect(says(page('c', 'b'))).toBe(true)
  })

  it('takes no answer in that moment that was meant for the one before', async () => {
    const { call, answers, times } = scripted({
      seeWhoseChild: list('Kuttima', 'Bujji'),
      answerWhoseChild: yes({ done: true }),
    })
    const flow = createWhoseChild(call)
    await flow.open()
    answers.seeWhoseChild = list('Bujji')
    flow.kept.look(true)
    await settled()
    expect(flow.now()).toMatchObject({ data: { questions: [{ id: 'Bujji' }], isWorking: false, isResting: true } })
    expect(await flow.answer('Bujji' as never, true)).toBe(false)
    expect(times('answerWhoseChild')).toBe(0)
    await vi.advanceTimersByTimeAsync(500)
    expect(flow.now()).toMatchObject({ data: { isResting: false } })
  })
})
