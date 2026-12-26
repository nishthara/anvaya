import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createNewHere } from '../../web/src/flows/new-here'
import { createSomebodyNew } from '../../web/src/flows/somebody-new'
import { no, scripted, yes } from '../support/flows'

/** Waits don't take any time here. */
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 })
})
afterEach(() => {
  vi.useRealTimers()
})

const list = (...items: unknown[]) => yes({ items, next: null })
const done = yes({ done: true })
const CIRCLE = { id: 'family', name: 'The family' }
const suresh = (confirmed: string | null) => ({ id: 'suresh', name: 'Suresh', callName: null, confirmed })
const isNew = (more: object) => ({
  ...{ id: 'n', child: { id: 'k', name: 'Kuttima' }, circle: CIRCLE, person: { personId: 'suresh', name: 'Suresh' } },
  ...{ saidYes: false, isLater: false, isUnconfirmed: false, waitsFor: [], ...more },
})
const backendWith = (confirmed: string | null, more: object) =>
  scripted({
    ...{ seeCircles: list({ ...CIRCLE, members: [suresh(confirmed)] }), seeNewcomers: list(isNew(more)) },
    ...{ letNewcomerSee: done, keepFromNewcomer: done, changeRelationship: done },
  })
const ready = <T>(now: { show: string; data?: T }): T => {
  if (now.show !== 'ready' || !now.data) throw new Error(`It shows ${now.show}`)
  return now.data
}

it('the card never says that somebody sees the child when it could not look again after the yes', async () => {
  const { call, answers } = backendWith(null, {})
  const flow = createSomebodyNew(call)
  await flow.open()
  answers.seeNewcomers = no('offline')
  await flow.answer(ready(flow.now()).cards[0]?.key ?? '', 'yes')
  const now = flow.now()
  // With nobody to wait for, the page says "Suresh sees Kuttima now."
  expect(now.show === 'ready' && now.data.did?.is === 'yes' && now.data.did.waitsFor.length === 0).toBe(false)
})

it('the child’s page never says it either', async () => {
  const { call, answers } = backendWith(null, {})
  const flow = createNewHere(call)
  await flow.open()
  answers.seeNewcomers = no('offline')
  await flow.letSee('n' as never)
  const now = flow.now()
  expect(now.show === 'ready' && now.data.did?.is === 'yes' && now.data.did.waitsFor.length === 0).toBe(false)
})

it('after a yes of which only the half about the child arrived, the card still names the child', async () => {
  const { call } = backendWith('waiting', { saidYes: true, isUnconfirmed: true })
  const flow = createSomebodyNew(call)
  await flow.open()
  expect(ready(flow.now()).cards[0]?.children).toMatchObject([{ name: 'Kuttima' }])
})

it('takes no second quick tap on the child’s page as a yes for the next person', async () => {
  const ravi = { id: 'r', person: { personId: 'ravi', name: 'Ravi' } }
  const { call, answers, asked } = backendWith(null, {})
  answers.seeNewcomers = list(isNew({}), isNew(ravi))
  const flow = createNewHere(call)
  await flow.open()
  answers.seeNewcomers = list(isNew(ravi))
  const answering = flow.letSee('n' as never)
  await vi.waitFor(() => {
    expect(ready(flow.now()).asks).toMatchObject([{ id: 'r' }])
  })
  // Ravi's button is now where the one for Suresh was.
  expect(await flow.letSee('r' as never)).toBe(false)
  await answering
  expect(asked.filter(({ name }) => name === 'letNewcomerSee')).toHaveLength(1)
})
