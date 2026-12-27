import { afterEach, describe, expect, it, vi } from 'vitest'
import { createWhoseChild } from '../../web/src/flows/whose-child'
import { no, scripted, yes } from '../support/flows'

const QUESTION = {
  ...{ id: 'q', child: 'Kuttima', circle: { id: 'cousins', name: 'Cousins' } },
  askedBy: { personId: 'meera', name: 'Meera' },
}
const list = (...items: unknown[]) => yes({ items, next: null })

async function isAsked(answer: object) {
  const backend = scripted({ seeWhoseChild: list(QUESTION), answerWhoseChild: answer })
  const flow = createWhoseChild(backend.call)
  await flow.open()
  return { ...backend, flow }
}

describe('being asked whose child it is', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('looks the same after a yes and a no', async () => {
    const after = []
    for (const isTheirs of [true, false]) {
      const { flow, asked, answers } = await isAsked(yes({ done: true }))
      expect(flow.now()).toMatchObject({ data: { questions: [QUESTION], isAnswered: false } })
      answers.seeWhoseChild = list()
      expect(await flow.answer('q' as never, isTheirs)).toBe(true)
      expect(asked).toContainEqual({ name: 'answerWhoseChild', input: { questionId: 'q', isTheirs } })
      after.push(flow.now())
    }
    expect(after[0]).toEqual(after[1])
    expect(after[0]).toMatchObject({ data: { questions: [], isAnswered: true, trouble: null } })
  })

  it('is found by itself after a short break in the connection, and then nobody asks over and over', async () => {
    vi.useFakeTimers()
    const backend = scripted({ seeWhoseChild: no('offline') })
    const flow = createWhoseChild(backend.call)
    await flow.open()
    expect(flow.now()).toEqual({ show: 'offline' })
    backend.answers.seeWhoseChild = list(QUESTION)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(flow.now()).toMatchObject({ show: 'ready', data: { questions: [QUESTION] } })
    await vi.advanceTimersByTimeAsync(600_000)
    expect(backend.times('seeWhoseChild')).toBe(2)
    flow.close()
  })

  it('doesn’t take a second quick tap as an answer to the next question', async () => {
    vi.useFakeTimers()
    const { flow, answers, times } = await isAsked(yes({ done: true }))
    const next = { ...QUESTION, id: 'q2', child: 'Bujji' }
    answers.seeWhoseChild = list(next)
    const first = flow.answer('q' as never, true)
    await vi.advanceTimersByTimeAsync(400)
    // The next one is there already, where the first one was.
    expect(flow.now()).toMatchObject({ data: { questions: [next], isAnswered: true } })
    expect(await flow.answer('q2' as never, true)).toBe(false)
    expect(times('answerWhoseChild')).toBe(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(await first).toBe(true)
    expect(flow.now()).toMatchObject({ data: { isAnswered: true, isWorking: false } })
    answers.seeWhoseChild = list()
    expect(await flow.answer('q2' as never, true)).toBe(true)
  })

  it.each(['offline', 'not_found'] as const)('says so when nothing arrived: %s', async (error) => {
    const { flow } = await isAsked(no(error))
    expect(await flow.answer('q' as never, true)).toBe(false)
    expect(flow.now()).toMatchObject({ data: { trouble: error, isAnswered: false, isWorking: false } })
  })
})
