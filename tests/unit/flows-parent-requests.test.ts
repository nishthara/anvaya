import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hold } from '../../web/src/flows/held'
import { createParentRequests, tickedOn } from '../../web/src/flows/parent-requests'
import { theirsAlone } from '../../web/src/flows/theirs'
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

describe('what somebody ticked before they say yes', () => {
  const asks = (personId: string) => ({
    childId: 'kuttima',
    name: 'Kuttima',
    askedBy: { personId, name: personId },
    circles: [],
  })
  const list = (...items: unknown[]) => yes({ items, next: null })
  const TICKED = { isGuardian: true, on: ['family'] } as never
  const NOTHING = { isGuardian: false, on: [] }

  async function kamala() {
    const backend = scripted({ seeParentRequests: list(asks('arjun')) })
    const turn = hold(0)
    const here = { ...turn, settled: () => null, meet: vi.fn(), who: () => 'kamala', ask: vi.fn() }
    const flow = theirsAlone({ call: backend.call, here: here, make: createParentRequests })
    await flow.open()
    const ticked = (personId = 'arjun') => {
      const now = flow.now()
      return now.show === 'ready' ? tickedOn(now.data, asks(personId) as never) : null
    }
    flow.tick(asks('arjun') as never, TICKED)
    expect(ticked()).toMatchObject(TICKED)
    const finds = async (answer: unknown) => {
      backend.answers.seeParentRequests = answer
      await flow.open()
    }
    return { flow, turn, ticked, finds }
  }

  it('is still there after a minute without a connection', async () => {
    const { flow, ticked, finds } = await kamala()
    await finds(no('offline'))
    flow.kept.cover()
    expect(ticked()).toBeNull()
    await finds(list(asks('arjun')))
    expect(ticked()).toMatchObject(TICKED)
    flow.close()
  })

  it('is nothing for somebody else who is here now and is asked about the same child', async () => {
    const { flow, turn, ticked } = await kamala()
    turn.set(1)
    await flow.open()
    expect(ticked()).toEqual(NOTHING)
    flow.close()
  })

  it('is nothing when somebody else asks about the same child', async () => {
    const { flow, ticked, finds } = await kamala()
    flow.kept.cover()
    await finds(list(asks('meera')))
    expect(ticked('meera')).toEqual(NOTHING)
    flow.close()
  })

  it.each([
    ['the question is taken back', list()],
    ['they are signed out', no('sign_in_required')],
  ])('is forgotten when %s', async (_, answer) => {
    const { flow, ticked, finds } = await kamala()
    await finds(answer)
    await finds(list(asks('arjun')))
    expect(ticked()).toEqual(NOTHING)
    flow.close()
  })
})
