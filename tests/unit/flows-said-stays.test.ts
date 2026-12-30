import type { EndpointName } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSayTo } from '../../web/src/flows/say-to'
import { createSide } from '../../web/src/flows/side'
import { createTell } from '../../web/src/flows/tell'
import { createMemoryDrafts } from '../support/drafts'
import { fakeMicrophone, fakeSound, no, yes } from '../support/flows'
import { heldBack, says } from '../support/held-back'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const [arjun, appa] = ['arjun', 'raman'].map((personId) => ({ personId, name: personId }))
const question = { id: 'q1', kind: 'question', author: arjun, text: 'Why?', hasAudio: false }
const story = { id: 's1', kind: 'story', author: appa, text: null, speakerConfirmed: true }
const thread = (...turns: object[]) => yes({ id: 't1', circleId: 'home', askedBy: arjun, teller: appa, turns })
const members = [arjun, appa].map((one) => ({ id: one?.personId, name: one?.name, role: 'member', joined: true }))
const text = (words: string) => ({ said: { kind: 'text', text: words } })

function needs(slow: EndpointName[], answers: object) {
  const backend = heldBack(slow, {
    ...{
      seeProfile: yes({ id: 'arjun' }),
      seeThread: thread(question, story),
      seeCircle: yes({ id: 'home', members }),
    },
    ...{ seeLimits: yes({ messageSeconds: 60, storySeconds: 300 }), seeConsents: yes({ items: [], next: null }) },
    ...{ startUpload: yes({ audioId: 'a1', uploadUrl: 'https://files.test/a1' }), setConsent: yes({}), agree: yes({}) },
    ...{ seeSideHint: yes({ soundsLikeItsOwn: false }), leaveGathering: yes({}), markHeard: yes({}), ...answers },
  })
  const listen = fakeMicrophone().listen
  const of = { call: backend.call, threadId: 't1' as never, put: () => Promise.resolve(true), listen, sound: fakeSound }
  return { backend, of }
}

describe('a word to one person', () => {
  const ARRIVED = yes({ id: 'r1', kind: 'reply', author: arjun, text: '' })
  async function saying(slow: EndpointName[], reply: unknown) {
    const { backend, of } = needs(slow, { reply })
    const flow = createSayTo(of)
    await flow.open()
    flow.write('Thank you')
    return { flow, backend }
  }

  it('stays as it was while it waits for their yes to the check', async () => {
    const { flow, backend } = await saying(['agree'], no('check_needed'))
    await flow.send()
    backend.answers.reply = ARRIVED
    const going = flow.agree()
    flow.write('Thank you, but')
    await says(flow)
    flow.allowAi(true)
    backend.letGo()
    await going
    expect(backend.inputs('reply')).toMatchObject([text('Thank you'), text('Thank you')])
    expect(flow.now()).toMatchObject({ show: 'sent' })
  })

  it('goes after signing in, but not when it has changed since', async () => {
    const { flow, backend } = await saying([], no('sign_in_required'))
    await flow.send()
    flow.write('Thank you, but')
    backend.answers.reply = ARRIVED
    await flow.signedIn()
    expect(backend.times('reply')).toBe(1)
    expect(flow.now()).toMatchObject({ show: 'writing', trouble: null, words: 'Thank you, but' })

    backend.answers.reply = no('sign_in_required')
    await flow.send()
    backend.answers.reply = ARRIVED
    await flow.signedIn()
    expect(flow.now()).toMatchObject({ show: 'sent' })
  })
})

describe('a side', () => {
  const ADDED = yes({ id: 's2', threadId: 't9' })
  async function adding(slow: EndpointName[], addSide: unknown) {
    const { backend, of } = needs(slow, { addSide })
    const flow = createSide(of)
    await flow.open()
    flow.write('My first car')
    return { flow, backend }
  }

  it('stays as it was while it waits for the hint and for their yes to the check', async () => {
    const { flow, backend } = await adding(['seeSideHint', 'agree'], no('check_needed'))
    const first = flow.send()
    flow.write('Something else')
    backend.letGo()
    await first
    backend.answers.addSide = ADDED
    const going = flow.agree()
    flow.write('Something else')
    await going
    expect(backend.inputs('addSide')).toMatchObject([text('My first car'), text('My first car')])
  })

  it('that they wanted to be its own becomes that after signing in too', async () => {
    const { flow, backend } = await adding([], no('sign_in_required'))
    await flow.sendAsItsOwn()
    backend.answers.addSide = ADDED
    await flow.signedIn()
    expect(flow.now()).toMatchObject({ show: 'sent', isItsOwn: true })
  })

  it('waits until they press "send" when it has changed before they signed in', async () => {
    const { flow, backend } = await adding([], no('sign_in_required'))
    await flow.sendHere()
    flow.write('Something else')
    backend.answers.addSide = ADDED
    await flow.signedIn()
    expect(backend.times('addSide')).toBe(1)
    expect(flow.now()).toMatchObject({ show: 'writing', trouble: null })
  })

  it('with other words is asked about anew, whatever they said about the ones before', async () => {
    const { flow, backend } = await adding([], no('check_needed'))
    await flow.sendAsItsOwn()
    flow.write('Something else')
    backend.answers = Object.assign(backend.answers, { addSide: ADDED, seeSideHint: yes({ soundsLikeItsOwn: true }) })
    await flow.agree()
    expect(backend.times('addSide')).toBe(1)
    expect(flow.now()).toMatchObject({ show: 'writing', soundsLikeItsOwn: true, trouble: null })
  })
})

describe('a story', () => {
  const TOLD = yes(story)
  async function telling(slow: EndpointName[], reply: unknown) {
    const { backend, of } = needs(slow, { reply, seeProfile: yes({ id: 'raman' }), seeThread: thread(question) })
    const flow = createTell({ ...of, drafts: createMemoryDrafts(), typed: createMemoryDrafts() })
    await flow.open()
    await says(flow)
    flow.allowAi(false)
    return { flow, backend }
  }
  const recordingOf = ({ now }: Awaited<ReturnType<typeof telling>>['flow']) => {
    const state = now()
    return state.show === 'question' && state.recorder.is === 'recorded' ? state.recorder.recording : null
  }

  it('stays as it was while it waits for their yes to the check', async () => {
    const { flow, backend } = await telling(['agree'], no('check_needed'))
    await flow.send()
    backend.answers.reply = TOLD
    const [going, before] = [flow.agree(), recordingOf(flow)]
    flow.allowAi(true)
    await flow.recordAgain()
    expect(recordingOf(flow)).toBe(before)
    backend.letGo()
    await going
    expect(backend.inputs('setConsent')).toMatchObject([{ granted: false }, { granted: false }])
    expect(flow.now()).toMatchObject({ show: 'sent' })
  })

  it('shows what they said about AI as it goes', async () => {
    const { flow, backend } = await telling(['setConsent'], no('offline'))
    const going = flow.send()
    flow.allowAi(true)
    backend.letGo()
    await going
    expect(flow.now()).toMatchObject({ aiAllowed: false, trouble: 'offline' })
  })

  it('waits until they press "send" when they told it anew before they signed in', async () => {
    const { flow, backend } = await telling([], no('sign_in_required'))
    await flow.send()
    await flow.recordAgain()
    backend.answers.reply = TOLD
    // The same sound, but told once more.
    await says(flow)
    await flow.signedIn()
    expect(backend.times('reply')).toBe(1)
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
  })
})

it.each([
  ['a word to one person', createSayTo],
  ['a side', createSide],
])('%s, typed, goes nowhere while the phone asks whether it may listen', async (_, create) => {
  const { backend, of } = needs([], { reply: yes(story), addSide: yes({ id: 's2', threadId: 't9' }) })
  const flow = create({ ...of, listen: () => new Promise<never>(() => undefined) })
  await flow.open()
  flow.write('Thank you')
  void flow.record()
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'writing', recorder: { is: 'asking' }, words: 'Thank you' })
  expect(backend.times('reply') + backend.times('addSide')).toBe(0)
})
