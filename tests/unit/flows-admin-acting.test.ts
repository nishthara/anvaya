import type { AdminCaseId, SafetyThing } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { closableFor } from '../../web/src/flows'
import { createAdmin } from '../../web/src/flows/admin'
import type { AdminFlow } from '../../web/src/flows/admin-state'
import { no, NO_PASSKEYS, scripted, yes } from '../support/flows'

const C1 = 'c1' as AdminCaseId
const ONE = { id: C1, version: 3, why: 'disputed', kind: 'post', closures: [] }
const DONE = yes({ done: true })
const page = (items: unknown[], next: string | null = null) => yes({ items, next })
const ORDER = { kind: 'post', id: 'p1' } as unknown as SafetyThing
const LINE = { id: 'r1', did: 'shut', caseId: C1, by: 'lakshmi' }

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})
async function open(answers = {}) {
  const backend = scripted({ seeCases: page([ONE]), seeDoubts: page([]), seeCase: yes(ONE), ...answers })
  const flow = createAdmin(backend.call, NO_PASSKEYS)
  await flow.open()
  const input = (name: string) => backend.asked.findLast((one) => one.name === name)?.input
  return { ...backend, flow, input }
}

it.each([
  ['now', 'shut'],
  ['good', 'asked_for_good'],
] as const)('closes an account for %s, and stays with the case', async (long, did) => {
  const { flow, answers, input } = await open({ shutDown: DONE })
  await flow.choose(C1)
  const closures = [{ of: 'account', state: 'for_now' }]
  answers.seeCase = yes({ ...ONE, closures })
  await flow.shut('account', long, 'does_harm')
  expect(input('shutDown')).toEqual({ caseId: 'c1', of: 'account', for: long, reason: 'does_harm' })
  expect(flow.now()).toMatchObject({ show: 'case', did, one: { closures }, isWorking: false, trouble: null })
})

it('sends no reason that nobody gave', async () => {
  const { flow, input } = await open({ shutDown: DONE, decideCase: DONE })
  await flow.choose(C1)
  await flow.shut('circle', 'now')
  expect(input('shutDown')).not.toHaveProperty('reason')
  await flow.decide('closed')
  expect(input('decideCase')).not.toHaveProperty('reason')
})

it('what others can see is decided only after a look, and is said to stay open or to be closed', async () => {
  const said = { ...ONE, why: 'reported', about: 'threats', decision: 'waiting', othersCanSee: true }
  const evidence = { words: 'You will be sorry', files: [], earlier: [] }
  const answers = { seeCase: yes(said), decideCase: DONE, lookAtCase: yes(evidence) }
  for (const [decision, did] of [
    ['open', 'stays_open'],
    ['closed', 'closed_for_all'],
  ] as const) {
    const { flow, times } = await open(answers)
    await flow.choose(C1)
    await flow.decide(decision)
    expect(times('decideCase')).toBe(0)
    await flow.look()
    await flow.decide(decision)
    expect(flow.now()).toMatchObject({ show: 'cases', did })
  }
})

it.each([
  [{ othersCanSee: true, needsBoth: false }, 'open'],
  [{ othersCanSee: false, needsBoth: true }, 'needs_both'],
  [{ othersCanSee: false, needsBoth: false }, 'saved'],
  [null, 'saved'],
])('after a yes it says only what the server says is so: %o', async (now, did) => {
  const { flow, answers } = await open({ decideCase: DONE, lookAtCase: yes({ words: '', files: [], earlier: [] }) })
  await flow.choose(C1)
  await flow.look()
  answers.seeCase = now ? yes({ ...ONE, ...now }) : no('offline')
  await flow.decide('open')
  expect(flow.now()).toMatchObject({ show: 'cases', did })
})

it.each([
  ['offline', 'offline'],
  ['internal_error', 'failed'],
] as const)('says that an answer was saved, also when the list can’t be loaded after it: %s', async (error, show) => {
  const { flow, answers } = await open({ decideCase: DONE })
  await flow.choose(C1)
  answers.seeDoubts = no(error)
  await flow.decide('closed')
  expect(flow.now()).toEqual({ show, did: 'closed' })
  await flow.open()
  expect(flow.now()).toEqual({ show, did: 'closed' })
  answers.seeDoubts = page([])
  await flow.open()
  expect(flow.now()).toMatchObject({ show: 'cases', did: 'closed' })
  await flow.open()
  expect(flow.now()).toMatchObject({ show: 'cases', did: null })
})

it('says it once they are in again, when their time ended just after an answer, and never to whoever opens the page later', async () => {
  const door = { startAdmin: no('invalid_request'), seeWaysIn: yes({ hasPassword: true }) }
  for (const [isPutAway, did] of [
    [false, 'closed'],
    [true, null],
  ] as const) {
    const { flow, answers } = await open({ decideCase: DONE, ...door })
    await flow.choose(C1)
    answers.seeCases = no('not_found')
    await flow.decide('closed')
    expect(flow.now()).toMatchObject({ show: 'door', isOver: true })
    if (isPutAway) flow.close()
    answers.seeCases = page([ONE])
    await flow.open()
    expect(flow.now()).toMatchObject({ show: 'cases', did })
  }
})

it('says it also after they asked for the list twice at the same moment', async () => {
  const { flow, answers } = await open({ decideCase: DONE })
  await flow.choose(C1)
  answers.seeCases = no('offline')
  await flow.decide('closed')
  answers.seeCases = page([ONE])
  await Promise.all([flow.open(), flow.open()])
  expect(flow.now()).toMatchObject({ show: 'cases', did: 'closed' })
})

it('sends the reason with a decision', async () => {
  const { flow, input } = await open({ decideCase: DONE })
  await flow.choose(C1)
  await flow.decide('closed', 'without_a_yes')
  expect(input('decideCase')).toMatchObject({ decision: 'closed', reason: 'without_a_yes' })
})

it('opens again, and says what is wrong when it can’t', async () => {
  const { flow, answers } = await open({ openAgain: DONE })
  await flow.choose(C1)
  await flow.openAgain('circle')
  expect(flow.now()).toMatchObject({ show: 'case', did: 'opened_again' })
  answers.openAgain = no('not_found')
  await flow.openAgain('circle')
  expect(flow.now()).toMatchObject({ show: 'case', did: null, trouble: 'not_possible' })
  answers.openAgain = no('offline')
  await flow.openAgain('circle')
  expect(flow.now()).toMatchObject({ show: 'case', did: null, trouble: 'offline' })
  answers.shutDown = no('not_yours_to_decide')
  await flow.shut('account', 'now')
  expect(flow.now()).toMatchObject({ show: 'case', trouble: 'not_yours' })
})

it.each(['offline', 'internal_error', 'not_found'] as const)(
  'says what was done, also when its case can’t be loaded after it: %s',
  async (error) => {
    const changes = [
      ['shut', (flow: AdminFlow) => flow.shut('account', 'now')],
      ['asked_for_good', (flow: AdminFlow) => flow.shut('circle', 'good')],
      ['opened_again', (flow: AdminFlow) => flow.openAgain('account')],
      ['took_order', (flow: AdminFlow) => flow.takeOrder(ORDER)],
    ] as const
    for (const [did, change] of changes) {
      const { flow, answers } = await open({ shutDown: DONE, openAgain: DONE, takeOrder: yes(ONE) })
      if (did === 'took_order') flow.beginOrder()
      else await flow.choose(C1)
      answers.seeCase = no(error)
      await change(flow)
      expect(flow.now()).toMatchObject({ show: 'cases', did, trouble: null })
      // Whoever only looks still hears what is wrong.
      await flow.choose(C1)
      expect(flow.now()).toMatchObject({ show: 'cases', did: null, trouble: expect.any(String) as string })
    }
  },
)

it('says what was done when neither its case nor the list comes', async () => {
  const { flow, answers } = await open({ shutDown: DONE })
  await flow.choose(C1)
  Object.assign(answers, { seeCase: no('offline'), seeCases: no('offline') })
  await flow.shut('account', 'now')
  expect(flow.now()).toEqual({ show: 'offline', did: 'shut' })
})

it('takes an order, and leads to its case', async () => {
  const { flow, input } = await open({ takeOrder: yes(ONE) })
  await flow.takeOrder(ORDER)
  expect(input('takeOrder')).toBeUndefined()
  flow.beginOrder()
  expect(flow.now()).toMatchObject({ show: 'order', trouble: null })
  await flow.takeOrder(ORDER)
  expect(input('takeOrder')).toEqual({ order: ORDER })
  expect(flow.now()).toMatchObject({ show: 'case', did: 'took_order' })
})

it('stays with the order when there is no such thing, and goes to the door when the time is over', async () => {
  const { flow, answers } = await open({ takeOrder: no('not_found') })
  flow.beginOrder()
  await flow.takeOrder(ORDER)
  expect(flow.now()).toMatchObject({ show: 'order', trouble: 'not_possible' })
  Object.assign(answers, {
    ...{ seeCases: no('not_found'), startAdmin: no('invalid_request'), seeWaysIn: yes({ hasPassword: true }) },
  })
  await flow.takeOrder(ORDER)
  expect(flow.now()).toMatchObject({ show: 'door', isOver: true })
})

it('shows what both did, older ones too, and opens what a line is about', async () => {
  const { flow, answers, input } = await open({ seeRecords: page([LINE], 'older'), seeProfile: yes({ id: 'lakshmi' }) })
  await flow.seeRecords()
  expect(flow.now()).toMatchObject({ show: 'records', records: [LINE], me: 'lakshmi', hasMore: true })
  answers.seeRecords = page([LINE, { ...LINE, id: 'r2' }])
  await flow.more()
  expect(input('seeRecords')).toEqual({ before: 'older' })
  expect(flow.now()).toMatchObject({ records: [{ id: 'r1' }, { id: 'r2' }], hasMore: false, isWorking: false })
  await flow.choose(C1)
  expect(flow.now()).toMatchObject({ show: 'case', one: { id: 'c1' } })
})

it('keeps no records on the screen once the time is over', async () => {
  const { flow, answers } = await open({ seeRecords: page([LINE]), seeProfile: yes({ id: 'lakshmi' }) })
  await flow.seeRecords()
  Object.assign(answers, {
    ...{ seeCases: no('not_found'), startAdmin: no('invalid_request'), seeWaysIn: yes({ hasPassword: true }) },
  })
  await vi.advanceTimersByTimeAsync(15 * 60_000)
  expect(flow.now()).toMatchObject({ show: 'door', isOver: true })
})

it('offers only what there can be to close', () => {
  const closures = [{ of: 'account', state: 'for_good' }] as const
  const about = { why: 'reported', about: 'threats' } as const
  expect(closableFor({ ...about, kind: 'post', closures: [] })).toEqual(['account', 'circle'])
  expect(closableFor({ ...about, kind: 'person', closures: [] })).toEqual(['account'])
  expect(closableFor({ ...about, kind: 'post', closures: [...closures] })).toEqual(['circle'])
  // It would cut them off from their family.
  expect(closableFor({ ...about, about: 'self_harm', kind: 'post', closures: [] })).toEqual([])
})
