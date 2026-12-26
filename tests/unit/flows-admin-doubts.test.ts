import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createAdmin } from '../../web/src/flows/admin'
import { no, NO_PASSKEYS, scripted, yes } from '../support/flows'

const page = (items: unknown[]) => yes({ items, next: null })
const WAITS = { id: 'd1', decision: 'waiting', isShown: false, isGone: false, mayDecide: true, version: 2 }
const BEFORE = { ...WAITS, id: 'd2', decision: 'closed' }
const DONE = yes({ done: true })
const PEOPLE = [{ as: 'says_parent', personId: 'meera', name: 'Meera', email: null }]

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})
async function open(answers = {}) {
  const backend = scripted({ seeCases: page([]), seeDoubts: page([WAITS, BEFORE]), ...answers })
  const flow = createAdmin(backend.call, NO_PASSKEYS)
  await flow.open()
  const input = (name: string) => backend.asked.findLast((one) => one.name === name)?.input
  return { ...backend, flow, input }
}

it('lists what somebody said against a parent beside the cases', async () => {
  const { flow } = await open()
  expect(flow.now()).toMatchObject({ show: 'cases', cases: [], doubts: [WAITS, BEFORE] })
  flow.chooseDoubt('d1' as never)
  expect(flow.now()).toMatchObject({ show: 'doubt', one: WAITS, whose: null, isWorking: false, trouble: null })
  await flow.back()
  expect(flow.now()).toMatchObject({ show: 'cases' })
})

it('says who they are only when asked, with a reason', async () => {
  const { flow, input } = await open({ askWhoseDoubt: yes({ people: PEOPLE }) })
  flow.chooseDoubt('d1' as never)
  expect(input('askWhoseDoubt')).toBeUndefined()
  await flow.askWhose('child_in_danger')
  expect(input('askWhoseDoubt')).toEqual({ doubtId: 'd1', because: 'child_in_danger' })
  expect(flow.now()).toMatchObject({ show: 'doubt', whose: PEOPLE, isWorking: false })
})

it.each([
  ['open', 'child_shown'],
  ['closed', 'child_hidden'],
] as const)('decides %s with the version they saw, and is back with all that waits', async (decision, did) => {
  const { flow, input } = await open({ decideDoubt: DONE })
  flow.chooseDoubt('d1' as never)
  await flow.decide(decision, 'not_sure')
  expect(input('decideDoubt')).toEqual({ doubtId: 'd1', decision, version: 2, reason: 'not_sure' })
  expect(flow.now()).toMatchObject({ show: 'cases', did })
})

it('decides nothing when somebody has said something since, and shows what is there now', async () => {
  const { flow, answers } = await open({ decideDoubt: no('look_again') })
  flow.chooseDoubt('d1' as never)
  answers.seeDoubts = page([{ ...WAITS, version: 3 }])
  await flow.decide('open')
  expect(flow.now()).toMatchObject({ show: 'cases', doubts: [{ version: 3 }], trouble: 'look_again', did: null })
})

it('stays with it without a connection, and leads to the door when their time is over', async () => {
  const { flow, answers } = await open({ decideDoubt: no('offline') })
  flow.chooseDoubt('d1' as never)
  await flow.decide('closed')
  expect(flow.now()).toMatchObject({ show: 'doubt', trouble: 'offline', isWorking: false })
  Object.assign(answers, { decideDoubt: no('not_found'), seeCases: no('not_found'), seeDoubts: no('not_found') })
  Object.assign(answers, { startAdmin: no('invalid_request'), seeWaysIn: yes({ hasPassword: true }) })
  await flow.decide('closed')
  expect(flow.now()).toMatchObject({ show: 'door', isOver: true })
})
