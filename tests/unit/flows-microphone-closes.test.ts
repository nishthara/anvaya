import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAnswer } from '../../web/src/flows/answer'
import { createAsk } from '../../web/src/flows/ask'
import { createMyVoice } from '../../web/src/flows/my-voice'
import { createPosting } from '../../web/src/flows/posting'
import { createRecorder } from '../../web/src/flows/recorder'
import { createSayTo } from '../../web/src/flows/say-to'
import { createSide } from '../../web/src/flows/side'
import { createTell } from '../../web/src/flows/tell'
import type { Typed } from '../../web/src/flows/tell-kept'
import { startRecording } from '../../web/src/recording/microphone'
import { createMemoryDrafts } from '../support/drafts'
import { fakeMicrophone, fakeSound, no, scripted, yes } from '../support/flows'
import { says } from '../support/held-back'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** A phone that asks first, and lets us listen only once they tap "allow". */
function slowMicrophone() {
  const microphone = fakeMicrophone()
  let allow = (): void => undefined
  const allowed = new Promise<void>((resolve) => (allow = resolve))
  return {
    listen: () => allowed.then(microphone.listen),
    isOpen: () => microphone.isOpen,
    async allow() {
      allow()
      await vi.advanceTimersByTimeAsync(1000)
    },
  }
}
/** One that was allowed long ago. */
function quickMicrophone() {
  const microphone = fakeMicrophone()
  return { listen: microphone.listen, isOpen: () => microphone.isOpen, allow: () => Promise.resolve() }
}

const [arjun, appa] = ['arjun', 'raman'].map((personId) => ({ personId, name: personId }))
const question = { id: 'q1', kind: 'question', author: arjun, text: 'Why?', hasAudio: false }
const story = { id: 's1', kind: 'story', author: appa, text: null, speakerConfirmed: true }
const thread = (...turns: object[]) => yes({ id: 't1', circleId: 'home', askedBy: arjun, teller: appa, turns })
const members = ['arjun', 'raman', 'meera'].map((id) => ({ id, name: id, role: 'core', joined: true, callName: null }))
const HOME = { id: 'home', name: 'Home', members }
const LENT = yes({ voice: { mediaId: 'old', circles: [HOME], agreedAt: '2026-12-26T10:00:00.000Z' } })
const SENT = yes({ thread: { id: 't2', turns: [question] }, linkUrl: 'https://a.test/#x', expiresAt: null })
const TURN = yes({ id: 'r1', threadId: 't1', kind: 'reply', author: arjun, text: '' })
const UPLOAD = yes({ audioId: 'a1', uploadUrl: 'https://files.test/a1' })
/** Appa is signed in, and was asked. */
const TO_TELL = { seeThread: thread(question), seeProfile: yes({ id: 'raman', name: 'Raman' }) }
const NONE = yes({ items: [], next: null })

function phone(answers: object = {}, microphone: ReturnType<typeof slowMicrophone> = slowMicrophone()) {
  const backend = scripted({
    ...{ seeProfile: yes({ id: 'arjun', name: 'Arjun' }), seeCircles: yes({ items: [HOME], next: null }) },
    ...{ seeCircle: yes(HOME), seeThread: thread(question, story), seeVoice: LENT, takeVoiceBack: yes({}) },
    ...{ seeLimits: yes({ messageSeconds: 60, storySeconds: 300 }), seeConsents: NONE, seeChildren: NONE },
    ...{ startUpload: UPLOAD, startAnswerUpload: UPLOAD, setConsent: yes({}), markHeard: yes({}) },
    ...{ ask: SENT, handOver: SENT, reply: TURN, addSide: TURN, seeSideHint: yes({ soundsLikeItsOwn: false }) },
    ...{ answer: yes({ done: true }), seeQuestion: yes({ threadId: 't1', language: 'ta-IN', question: 'Why?' }) },
    ...{ sendLetter: yes({ id: 'l1', deliveries: [], to: arjun }), seeLetter: no('offline') },
    ...answers,
  })
  const of = {
    ...{
      call: backend.call,
      threadId: 't1' as never,
      drafts: createMemoryDrafts(),
      typed: createMemoryDrafts<Typed>(),
      secret: 'secret-of-the-link',
    },
    start: { circleId: 'home', personId: 'raman' },
    asSample: (audio: Blob) => Promise.resolve({ audio, ms: 9000 }),
    ...{ put: () => Promise.resolve(true), listen: microphone.listen, sound: fakeSound },
  }
  return { backend, microphone, of }
}

describe('the microphone closes', () => {
  it('when they stop, or choose to write, while the phone still asks', async () => {
    const microphone = slowMicrophone()
    const recorder = createRecorder(() => 60, microphone.listen)
    const asking = recorder.start()
    await recorder.stop()
    expect(recorder.now()).toEqual({ is: 'empty', tooShort: false })
    await microphone.allow()
    await asking
    expect(microphone.isOpen()).toBe(false)
    expect(recorder.now()).toEqual({ is: 'empty', tooShort: false })
  })

  it('before a typed question goes', async () => {
    const { backend, microphone, of } = phone()
    const flow = createAsk(of)
    await flow.open()
    flow.write('What did you play?')
    const asking = flow.record()
    await flow.send()
    expect(backend.times('ask')).toBe(0)
    await flow.stop()
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
    await microphone.allow()
    await asking
    expect(microphone.isOpen()).toBe(false)
  })

  it.each([
    ['the phone still asks', slowMicrophone],
    ['it listens', quickMicrophone],
  ])('when a question goes to somebody else, while %s', async (_, make) => {
    const { backend, microphone, of } = phone({ seeThread: thread(question) }, make())
    const flow = createAsk({ ...of, start: { insteadOf: 't1' } })
    await flow.open()
    const recording = flow.record()
    await vi.advanceTimersByTimeAsync(500)
    await flow.send()
    expect(backend.times('handOver')).toBe(1)
    await microphone.allow()
    await recording
    expect(microphone.isOpen()).toBe(false)
  })

  it.each([
    ['the phone still asks', slowMicrophone, yes({})],
    ['it listens', quickMicrophone, yes({})],
    ['it listens, without a connection', quickMicrophone, no('offline')],
  ])('when a voice is taken back, while %s', async (_, make, takeVoiceBack) => {
    const { backend, microphone, of } = phone({ takeVoiceBack }, make())
    const flow = createMyVoice(of)
    await flow.open()
    const recording = flow.record()
    await vi.advanceTimersByTimeAsync(500)
    await flow.takeBack()
    expect(backend.times('takeVoiceBack')).toBe(1)
    await microphone.allow()
    await recording
    expect(microphone.isOpen()).toBe(false)
    expect(flow.now()).toMatchObject({ show: 'voice', recorder: { is: 'empty' } })
  })

  it.each([
    ['a question', createAsk],
    ['a side', createSide],
    ['a word to one person', createSayTo],
    ['something shared', createPosting],
    ['a voice', createMyVoice],
    ['a story', createTell],
    ['an answer behind a private link', createAnswer],
  ])('when they leave the page while the phone still asks: %s', async (_, create) => {
    const { microphone, of } = phone(create === createTell ? TO_TELL : {})
    const flow = create(of)
    await flow.open()
    const asking = flow.record()
    expect(flow.now()).toMatchObject({ recorder: { is: 'asking' } })
    flow.close()
    await microphone.allow()
    await asking
    expect(microphone.isOpen()).toBe(false)
    // They come back, and nothing listens.
    await flow.open()
    expect(microphone.isOpen()).toBe(false)
  })
})

describe('the microphone stays closed once it has gone', () => {
  it.each([
    ['a question', 'sent', createAsk],
    ['a side', 'sent', createSide],
    ['a word to one person', 'sent', createSayTo],
    ['something shared', 'shared', createPosting],
  ])('%s', async (_, show, create) => {
    const { microphone, of } = phone({}, quickMicrophone())
    const flow = create(of)
    await flow.open()
    flow.write('We played kabaddi')
    await flow.send()
    expect(flow.now()).toMatchObject({ show })
    await flow.record()
    expect(microphone.isOpen()).toBe(false)
    flow.close()
  })

  it.each([
    ['a story', createTell],
    ['an answer behind a private link', createAnswer],
  ])('%s', async (_, create) => {
    const { microphone, of } = phone(TO_TELL, quickMicrophone())
    const flow = create(of)
    await flow.open()
    await says(flow)
    flow.allowAi(true)
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
    await flow.record()
    expect(microphone.isOpen()).toBe(false)
    flow.close()
  })
})

describe('the phone’s own microphone', () => {
  function stub(more: object) {
    const close = vi.fn()
    class FakeRecorder {
      static isTypeSupported = () => true
      start = () => undefined
      stop = () => undefined
      constructor() {
        Object.assign(this, more)
      }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    const getUserMedia = () => Promise.resolve({ getTracks: () => [{ stop: close }] })
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
    return close
  }

  it('closes when recording cannot begin', async () => {
    const close = stub({
      start() {
        throw new Error('No')
      },
    })
    await expect(startRecording()).rejects.toThrow('No')
    expect(close).toHaveBeenCalled()
  })

  it('closes when recording ended by itself', async () => {
    const close = stub({ state: 'inactive' })
    const finish = await startRecording()
    expect(await finish()).toMatchObject({ contentType: 'audio/webm' })
    expect(close).toHaveBeenCalled()
  })
})
