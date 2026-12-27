import type { Entry } from '@anvaya/shared'
import { describe, expect, it } from 'vitest'
import { comesFrom, createAdding, mayGo } from '../../web/src/flows/just-me'
import { createTimeline } from '../../web/src/flows/timeline'
import { no, scripted, yes } from '../support/flows'
import { list, meera } from '../support/true-page'

const POST = { kind: 'post', id: 'p' as never } as const
const done = yes({ done: true })
const add = (answers: object, wasIn = false) => {
  const script = scripted(answers)
  const inputs = (name: string) => script.asked.filter((one) => one.name === name).map(({ input }) => input)
  return { ...script, inputs, flow: createAdding(script.call, POST, wasIn) }
}

describe('adding something to Just me', () => {
  it('adds it, says so, and takes it out again', async () => {
    const { flow, inputs } = add({ addToJustMe: done, takeOutOfJustMe: done })
    expect(flow.now()).toEqual({ isIn: false, is: 'nothing', trouble: null })
    await flow.put(true)
    expect(flow.now()).toEqual({ isIn: true, is: 'added', trouble: null })
    await flow.put(false)
    expect(flow.now()).toEqual({ isIn: false, is: 'taken_out', trouble: null })
    expect(inputs('addToJustMe')).toEqual([{ what: POST }])
    expect(inputs('takeOutOfJustMe')).toEqual([POST])
  })

  it('asks once for two taps', async () => {
    const { flow, inputs } = add({ addToJustMe: done })
    await Promise.all([flow.put(true), flow.put(true)])
    expect(inputs('addToJustMe')).toHaveLength(1)
  })

  it.each([
    ['offline', 'offline'],
    ['sign_in_required', 'signed_out'],
    ['not_found', 'not_found'],
    ['internal', 'failed'],
  ] as const)('%s changes nothing, and can be tried again', async (error, trouble) => {
    const { flow, answers } = add({ addToJustMe: no(error) })
    await flow.put(true)
    expect(flow.now()).toEqual({ isIn: false, is: 'nothing', trouble })
    answers.addToJustMe = done
    await flow.put(true)
    expect(flow.now()).toMatchObject({ isIn: true, trouble: null })
  })

  it('follows what they did on another phone, and not what the page still said from before', async () => {
    const { flow } = add({ addToJustMe: done })
    await flow.put(true)
    flow.seen(false)
    expect(flow.now().isIn).toBe(true)
    flow.seen(true)
    flow.seen(false)
    expect(flow.now()).toEqual({ isIn: false, is: 'nothing', trouble: null })
  })
})

it('the page asks only for what is theirs, also for certain days and further back', async () => {
  const { call, asked } = scripted({ seeProfile: meera, seeCircles: list(), seeTimeline: list() })
  const inputs = (name: string) => asked.filter((one) => one.name === name).map(({ input }) => input)
  const flow = createTimeline({ call, everyMs: 0 })
  await flow.open()
  await flow.find({ by: 'happened', on: { year: 1974 } })
  flow.close()
  expect(inputs('seeTimeline')).toEqual([
    { order: 'arrived', justMe: true },
    { order: 'happened', from: '1974-01-01', to: '1974-12-31', justMe: true },
  ])
})

it.each([
  ['meera', { private: true, circles: [] }, 'only_me'],
  ['meera', { private: false, circles: [{ name: 'Home' }] }, 'also_in'],
  ['meera', { private: false, circles: [] }, 'in_none'],
  ['arjun', { private: false, circles: [{ name: 'Home' }] }, 'from'],
  ['arjun', { private: false, circles: [] }, 'in_none'],
  ['arjun', { private: false, circles: [], letter: { to: { personId: 'meera' } } }, 'between_two'],
  ['meera', { private: false, circles: [], letter: { to: { personId: 'arjun' } } }, 'between_two'],
  ['arjun', { private: false, circles: [{ name: 'Home' }], letter: { to: { personId: 'meera' } } }, 'between_two'],
  ['arjun', { private: false, circles: [{ name: 'Home' }], letter: { to: null } }, 'from'],
])('says where a card of %s comes from, with %j', (from, some, is) => {
  const entry = { from: { personId: from }, post: null, letter: null, memory: null, ...some } as unknown as Entry
  expect(comesFrom(entry, 'meera')).toBe(is)
})

it.each([
  ['a post of somebody else', 'post', { by: 'arjun' }, true],
  ['a letter to everybody', 'letter', { by: 'arjun', to: null }, true],
  ['a letter to them alone', 'letter', { by: 'arjun', to: { personId: 'meera' as never, name: null } }, false],
  ['their own memory', 'memory', { by: 'meera' }, false],
  ['their own letter to everybody', 'letter', { by: 'meera', to: null }, false],
  ['their own story', 'turn', { by: 'meera' }, true],
] as const)('says beforehand that it may go of what can go: %s', (_, kind, { by, ...to }, may) => {
  expect(mayGo(kind, { by: by as never, ...to }, 'meera' as never)).toBe(may)
})
