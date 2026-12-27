import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTalk } from '../../web/src/flows/helper'
import { fakeMicrophone, fakeSound, no, scripted, yes } from '../support/flows'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const reply = (more: object = {}) => ({
  ...{ says: 'What now?', speech: btoa('sound'), wants: 'words' },
  ...{ choices: [], pending: null, news: [], open: null, ...more },
})
const HELLO = () =>
  yes({ ...reply({ says: 'Hello.' }), conversationId: 'c1', endsAt: new Date(Date.now() + 600_000).toISOString() })
const MEERA = { kind: 'letter', personId: 'meera', name: 'Meera', circleId: 'home', circleName: 'Home' }
const settles = () => vi.advanceTimersByTimeAsync(0)

function phone(answers: object = {}) {
  const backend = scripted({
    ...{ seeHelper: yes({ isThere: true }), startHelper: HELLO(), tellHelper: yes(reply()), endHelper: yes({}) },
    ...{ startUpload: yes({ audioId: 'a1', uploadUrl: 'https://files.test/a1' }), setConsent: yes({}) },
    ...answers,
  })
  const microphone = fakeMicrophone()
  const sound = fakeSound()
  let loud = 1
  const flow = createTalk({
    call: backend.call,
    put: () => Promise.resolve(true),
    ear: () => ({ record: microphone.listen, loudness: () => loud }),
    sound: () => sound,
  })
  /** Presses for the first time, and hears the hello to its end. */
  const begins = async () => {
    await flow.open()
    void flow.press()
    await settles()
    sound.end()
    await settles()
  }
  const says = async (told: object = {}) => {
    if ('ok' in told) backend.answers.tellHelper = told
    else backend.answers.tellHelper = yes(reply(told))
    if (!microphone.isOpen) await flow.press()
    await vi.advanceTimersByTimeAsync(2000)
    await flow.press()
    await settles()
  }
  return { ...{ backend, microphone, sound, flow, begins, says }, isQuietNow: () => (loud = 0) }
}

describe('the big button', () => {
  it('opens no microphone, says nothing and spends nothing before it is pressed', async () => {
    const { flow, backend, microphone, sound } = phone()
    await flow.open()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(flow.now()).toEqual({ show: 'here', is: 'ready', says: null, offer: { is: 'nothing' }, trouble: null })
    expect([microphone.isOpen, sound.isPlaying]).toEqual([false, false])
    expect(backend.asked.map(({ name }) => name)).toEqual(['seeHelper'])
  })

  it('says hello and then listens, and never while it speaks', async () => {
    const { flow, microphone, sound } = phone()
    await flow.open()
    void flow.press()
    await settles()
    expect(flow.now()).toMatchObject({ is: 'greeting', says: 'Hello.' })
    expect([sound.isPlaying, microphone.isOpen]).toEqual([true, false])
    sound.end()
    await settles()
    expect(flow.now()).toMatchObject({ is: 'listening', says: 'Hello.' })
    expect([sound.isPlaying, microphone.isOpen]).toEqual([false, true])
  })

  it('listens at once when it is pressed during the hello', async () => {
    const { flow, microphone, sound } = phone()
    await flow.open()
    void flow.press()
    await settles()
    await flow.press()
    expect([sound.isPlaying, microphone.isOpen]).toEqual([false, true])
    expect(flow.now()).toMatchObject({ is: 'listening' })
  })

  it('waits for another press when the hello couldn’t be heard', async () => {
    const { flow, microphone, sound } = phone()
    await flow.open()
    sound.refuses = 'NotAllowedError'
    await flow.press()
    await settles()
    expect(flow.now()).toMatchObject({ is: 'ready', says: 'Hello.' })
    expect(microphone.isOpen).toBe(false)
    await flow.press()
    expect(microphone.isOpen).toBe(true)
  })

  it('says hello once, and after an answer listens only at the next press', async () => {
    const { backend, begins, says, microphone, sound, flow } = phone()
    await begins()
    await says()
    expect(flow.now()).toMatchObject({ is: 'answering' })
    sound.end()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(microphone.isOpen).toBe(false)
    await says()
    expect(backend.times('startHelper')).toBe(1)
    expect(backend.times('tellHelper')).toBe(2)
  })

  it('stops by itself after a silence', async () => {
    const { begins, isQuietNow, microphone, backend } = phone()
    await begins()
    isQuietNow()
    await vi.advanceTimersByTimeAsync(4000)
    expect(microphone.isOpen).toBe(false)
    expect(backend.times('tellHelper')).toBe(1)
  })

  it('sends nothing after two quick presses', async () => {
    const { flow, begins, backend, microphone } = phone()
    await begins()
    await flow.press()
    await settles()
    expect(flow.now()).toMatchObject({ is: 'ready', trouble: 'too_short' })
    expect(microphone.isOpen).toBe(false)
    expect(backend.times('startUpload')).toBe(0)
  })

  it('begins anew once the ten minutes are over', async () => {
    const { flow, begins, backend, microphone } = phone()
    await begins()
    flow.quiet()
    await vi.advanceTimersByTimeAsync(601_000)
    void flow.press()
    await settles()
    expect(backend.times('startHelper')).toBe(2)
    expect(microphone.isOpen).toBe(false)
  })
})

describe('leaving', () => {
  it('closes the microphone, sends nothing of what was said, and ends the conversation', async () => {
    const { flow, begins, backend, microphone, sound } = phone()
    await begins()
    await vi.advanceTimersByTimeAsync(2000)
    flow.close()
    await vi.advanceTimersByTimeAsync(60_000)
    expect([microphone.isOpen, sound.isPlaying]).toEqual([false, false])
    expect(backend.times('startUpload')).toBe(0)
    expect(backend.asked.at(-1)).toEqual({ name: 'endHelper', input: { conversationId: 'c1' } })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('doesn’t begin to listen or speak after they have left', async () => {
    const { flow, microphone, sound, backend } = phone()
    await flow.open()
    void flow.press()
    flow.close()
    await settles()
    expect([microphone.isOpen, sound.isPlaying]).toEqual([false, false])
    expect(backend.times('endHelper')).toBe(1)
  })

  it('an answer that comes once the phone is put away is only shown', async () => {
    const { flow, begins, microphone, sound } = phone()
    await begins()
    await vi.advanceTimersByTimeAsync(2000)
    void flow.press()
    flow.quiet()
    await settles()
    expect([microphone.isOpen, sound.isPlaying]).toEqual([false, false])
    expect(flow.now()).toMatchObject({ is: 'ready', says: 'What now?' })
  })
})

describe('what it understood', () => {
  it('is shown for a tap, and a message is never recorded or sent here', async () => {
    const { flow, begins, says, backend } = phone()
    await begins()
    await says({ wants: 'recording', for: MEERA })
    expect(flow.now()).toMatchObject({ offer: { is: 'person', ...MEERA } })
    await says({ says: 'Not sure' })
    expect(flow.now()).toMatchObject({ says: 'Not sure', offer: { is: 'ways' } })
    const kinds = backend.asked.flatMap(({ name, input }) =>
      name === 'tellHelper' ? [(input as { turn: { kind: string } }).turn.kind] : [],
    )
    expect(kinds).toEqual(['said', 'said'])
  })

  it('is one of two people, once they tap which', async () => {
    const { flow, begins, says, backend } = phone()
    await begins()
    const choices = ['m1', 'm2'].map((personId) => ({ personId, name: 'Meera', circleName: personId }))
    await says({ wants: 'choice', choices })
    expect(flow.now()).toMatchObject({ offer: { is: 'choice', choices } })
    backend.answers.tellHelper = yes(reply({ wants: 'recording', for: MEERA }))
    void flow.choose('m2' as never)
    await settles()
    expect(backend.asked.at(-1)?.input).toEqual({ conversationId: 'c1', turn: { kind: 'choice', personId: 'm2' } })
    expect(flow.now()).toMatchObject({ offer: { is: 'person', personId: 'meera' } })
  })

  it('is what is new, each with its own page, and only what still is', async () => {
    const seeNews = yes({ items: [{ turnId: 't1', threadId: 'thread1' }], next: null })
    const { flow, begins, says } = phone({ seeNews })
    await begins()
    const news = [
      { kind: 'letter', id: 'l1', from: 'Arjun' },
      { kind: 'story', id: 't1', from: 'Raman' },
      { kind: 'reply', id: 'gone', from: 'Meera' },
    ]
    await says({ news })
    expect(flow.now()).toMatchObject({
      offer: {
        is: 'things',
        things: [
          { kind: 'letter', letterId: 'l1', from: 'Arjun' },
          { kind: 'story', threadId: 'thread1', from: 'Raman' },
        ],
      },
    })
    await says({ open: news[2] })
    expect(flow.now()).toMatchObject({ offer: { is: 'ways' } })
  })
})

it('what it understood stays when something else was taken away, and goes when it was that', async () => {
  const home = (...ids: string[]) => yes({ items: [{ id: 'home', members: ids.map((id) => ({ id })) }], next: null })
  const { flow, begins, says, backend } = phone({ seeCircles: home('meera') })
  await begins()
  await says({ wants: 'recording', for: MEERA })
  flow.kept.look(true)
  await settles()
  expect(flow.now()).toMatchObject({ says: 'What now?', offer: { is: 'person' } })
  backend.answers.seeCircles = home()
  flow.kept.look(true)
  await settles()
  expect(flow.now()).toMatchObject({ says: null, offer: { is: 'ways' } })
  await says({ wants: 'recording', for: MEERA })
  // Nobody could be reached for a minute.
  flow.kept.cover?.()
  expect(flow.now()).toMatchObject({ says: null, offer: { is: 'ways' } })
})

describe('when it can’t', () => {
  it.each([
    ['offline', 'offline'],
    ['helper_unavailable', 'unavailable'],
    ['you_blocked_them', 'you_blocked_them'],
    ['not_found', 'over'],
    ['unexpected', 'failed'],
  ])('%s: says %s, and may be pressed again', async (error, trouble) => {
    const { flow, begins, says } = phone()
    await begins()
    await says(no(error))
    expect(flow.now()).toMatchObject({ show: 'here', is: 'ready', trouble })
  })

  it('says when the phone doesn’t let it listen', async () => {
    const { flow, begins, microphone } = phone()
    microphone.allowed = false
    await begins()
    expect(flow.now()).toMatchObject({ is: 'ready', trouble: 'no_microphone' })
  })

  it('lets them sign in again', async () => {
    const { flow, begins, says } = phone()
    await begins()
    await says(no('sign_in_required'))
    expect(flow.now()).toEqual({ show: 'signed_out' })
  })

  it('after a goodbye, or the last thing for today, the conversation is over', async () => {
    const { begins, says, sound, flow, backend } = phone()
    await begins()
    await says({ says: 'Tomorrow again.', wants: 'nothing' })
    expect(flow.now()).toMatchObject({ says: 'Tomorrow again.', offer: { is: 'ways' } })
    sound.end()
    flow.close()
    expect(backend.times('endHelper')).toBe(0)
  })
})

describe('the yes to AI', () => {
  it('is asked for only while it is all that is missing', async () => {
    const { flow, backend } = phone({ seeHelper: yes({ isThere: false, needsYes: true }) })
    await flow.open()
    expect(flow.now()).toMatchObject({ show: 'may_we', answer: null })
    await flow.press()
    expect(backend.times('startHelper')).toBe(0)
    await flow.allowAi(false)
    expect(flow.now()).toMatchObject({ show: 'may_we', answer: false })
    backend.answers.seeHelper = yes({ isThere: true })
    await flow.allowAi(true)
    expect(backend.asked.at(-2)).toEqual({ name: 'setConsent', input: { kind: 'ai_processing', granted: true } })
    expect(flow.now()).toMatchObject({ show: 'here', is: 'ready' })
    const off = phone({ seeHelper: yes({ isThere: false }) })
    await off.flow.open()
    expect(off.flow.now()).toEqual({ show: 'off' })
  })
})
