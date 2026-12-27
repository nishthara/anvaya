import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { no, yes } from '../support/flows'
import { named, members, list, card, HOME, posting } from '../support/one-reader'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T10:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('somebody who has not joined', () => {
  it('stands there, cannot be chosen, and it says what works instead', async () => {
    const { flow, now } = await posting()
    flow.sendTo('one')
    await vi.advanceTimersByTimeAsync(0)
    const one = (id: string) => now().readers.find(({ personId }) => personId === (id as never))
    expect(one('thatha')).toMatchObject({ may: 'not_joined', instead: 'link' })
    // Told a first story already, so no private link works any more.
    expect(one('chithi')).toMatchObject({ may: 'not_joined', instead: 'invite' })
    flow.write('Hello')
    flow.chooseReader('thatha' as never)
    expect(now().reader).toBeNull()
  })

  it('is not chosen either when they came from them', async () => {
    const { now } = await posting({}, { circleId: 'home', personId: 'thatha' })
    expect(now()).toMatchObject({ to: 'one', reader: null })
  })

  it('comes together with what works instead, also when that failed', async () => {
    const start = { circleId: 'home', personId: 'thatha' }
    const first = async (answers: object) => {
      const writing = (await posting(answers, start)).shown.find(({ show }) => show === 'writing')
      return writing?.show === 'writing' ? writing.readers.at(-2) : undefined
    }
    expect(await first({})).toMatchObject({ personId: 'thatha', instead: 'link' })
    expect(await first({ seeThreads: no('offline') })).toMatchObject({ personId: 'thatha', instead: null })
  })

  it('can be asked and invited only by whoever runs the circle', async () => {
    const circle = { ...HOME, members: members({ role: 'member' }) }
    const { flow, backend, now } = await posting({ seeCircles: list([circle]) })
    flow.sendTo('one')
    await vi.advanceTimersByTimeAsync(0)
    expect(now().readers.filter(({ may }) => may === 'not_joined')).toMatchObject([
      { instead: null },
      { instead: null },
    ])
    expect(backend.times('seeThreads')).toBe(0)
  })

  it('is looked up once for all of them, and anew when that failed', async () => {
    const { flow, backend, now } = await posting({ seeThreads: no('offline') })
    const chithi = () => now().readers.at(-1)
    flow.sendTo('one')
    await vi.advanceTimersByTimeAsync(0)
    expect(backend.times('seeThreads')).toBe(1)
    expect(chithi()).toMatchObject({ may: 'not_joined', instead: null })
    backend.answers.seeThreads = list([card])
    flow.sendTo('one')
    await vi.advanceTimersByTimeAsync(0)
    expect(backend.times('seeThreads')).toBe(2)
    expect(chithi()).toMatchObject({ instead: 'invite' })
  })

  it('has told no story when only somebody else was asked instead', async () => {
    const { flow, now } = await posting({ seeThread: yes({ turns: [{ kind: 'question', author: named('arjun') }] }) })
    flow.sendTo('one')
    await vi.advanceTimersByTimeAsync(0)
    expect(now().readers.at(-1)).toMatchObject({ personId: 'chithi', instead: 'link' })
  })
})
