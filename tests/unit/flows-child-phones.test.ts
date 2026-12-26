import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createChildPhones } from '../../web/src/flows/child-phones'
import { no, scripted, yes } from '../support/flows'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T10:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const phones = (openOn: object[] = []) => yes({ openOn, lastTimeLimit: null })
const inSeconds = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)

describe('a phone that was ended from another one', () => {
  /** It is said "still locked" only about a phone that was ended here, and none that was handed over since. */
  async function ended() {
    const open = phones([{ until: null }])
    const backend = scripted({ seeChildPhones: open, endChildViews: yes({ done: true }) })
    const flow = createChildPhones(backend.call, 'k' as never, 10_000)
    await flow.open()
    const sees = async (answer: unknown) => {
      backend.answers.seeChildPhones = answer
      await inSeconds(10)
      return flow.now()
    }
    return { ...backend, flow, open, sees }
  }

  it('isn’t said to be locked any more once it was handed over again, and that is over too', async () => {
    const { flow, answers, open, sees } = await ended()
    answers.seeChildPhones = phones()
    await flow.end()
    expect(flow.now()).toMatchObject({ data: { openOn: [], isEnded: true } })
    expect(await sees(open)).toMatchObject({ data: { isEnded: false } })
    expect(await sees(phones())).toMatchObject({ data: { openOn: [], isEnded: false } })
    flow.close()
  })

  it('nor when it was handed over again at the very moment it was ended', async () => {
    const { flow, sees } = await ended()
    await flow.end()
    expect(flow.now()).toMatchObject({ data: { openOn: [{ until: null }], isEnded: false } })
    expect(await sees(phones())).toMatchObject({ data: { openOn: [], isEnded: false } })
    flow.close()
  })

  it('is still said to be locked when the page could look again only later', async () => {
    const { flow, answers, sees } = await ended()
    answers.seeChildPhones = no('offline')
    await flow.end()
    expect(await sees(phones())).toMatchObject({ data: { openOn: [], isEnded: true } })
    flow.close()
  })
})
