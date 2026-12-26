import type { EndpointName } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMyVoice } from '../../web/src/flows/my-voice'
import { fakeMicrophone, fakeSound, no, yes } from '../support/flows'
import { heldBack, says } from '../support/held-back'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const [home, cousins] = ['home', 'cousins'].map((id) => ({ id, name: id, members: [] }))
const LENT = yes({ voice: { mediaId: 'old', circles: [home], agreedAt: '2026-12-26T10:00:00.000Z' } })

/** It is lent at home already, and they have said yes to a change. */
async function voice(slow: EndpointName[], answers: object = {}) {
  const backend = heldBack(slow, {
    ...{ seeCircles: yes({ items: [home, cousins], next: null }), seeVoice: LENT },
    ...{ lendVoice: LENT, takeVoiceBack: yes({ done: true }), ...answers },
  })
  const flow = createMyVoice({
    ...{ call: backend.call, put: () => Promise.resolve(true), listen: fakeMicrophone().listen, sound: fakeSound },
    asSample: (audio) => Promise.resolve({ audio, ms: 9000 }),
  })
  await flow.open()
  flow.agree(true)
  const now = () => {
    const state = flow.now()
    if (state.show !== 'voice') throw new Error(`It shows ${state.show}`)
    return state
  }
  const [lent, takenBack] = [() => backend.inputs('lendVoice'), () => backend.times('takeVoiceBack')]
  return { flow, backend, now, lent, takenBack }
}
type Voice = Awaited<ReturnType<typeof voice>>
const CHANGES: [string, (flow: Voice['flow']) => unknown][] = [
  [
    'another circle',
    (flow) => {
      flow.choose('cousins' as never)
    },
  ],
  [
    'their yes',
    (flow) => {
      flow.agree(false)
    },
  ],
  ['a recording', says],
]
const AT_HOME = { mediaId: 'old', circleIds: ['home'] }

describe('what was chosen for a voice stays chosen', () => {
  it.each(CHANGES)('while it is lent: %s', async (_, taps) => {
    const { flow, backend, now, lent } = await voice(['lendVoice'], { lendVoice: no('offline') })
    const going = flow.lend()
    await taps(flow)
    expect(now()).toMatchObject({
      ...{ doing: 'lending', chosen: ['home'], hasAgreed: true, recorder: { is: 'empty' } },
    })
    // A second press does nothing while it goes.
    const again = flow.lend()
    backend.letGo()
    await Promise.all([going, again])
    expect(lent()).toMatchObject([AT_HOME])
    expect(now()).toMatchObject({ doing: 'nothing', trouble: 'offline', chosen: ['home'] })
    flow.close()
  })

  it.each(CHANGES)('while it is taken back: %s', async (_, taps) => {
    const { flow, backend, now, lent, takenBack } = await voice(['takeVoiceBack'])
    const going = flow.takeBack()
    await taps(flow)
    expect(now()).toMatchObject({ doing: 'taking_back', chosen: ['home'], hasAgreed: true })
    const others = [flow.lend(), flow.takeBack()]
    backend.letGo()
    await Promise.all([going, ...others])
    expect([lent(), takenBack()]).toEqual([[], 1])
    flow.close()
  })
})

describe('after signing in', () => {
  const OUT = no('sign_in_required')

  it('it is lent when nothing was changed since', async () => {
    const { flow, backend, now, lent } = await voice([], { lendVoice: OUT })
    await flow.lend()
    expect(now()).toMatchObject({ trouble: 'signed_out' })
    backend.answers.lendVoice = LENT
    await flow.signedIn()
    expect(lent()).toMatchObject([AT_HOME, AT_HOME])
    expect(now()).toMatchObject({ doing: 'lent', trouble: null })
    flow.close()
  })

  it.each(CHANGES)('it waits until they press again when something was: %s', async (_, taps) => {
    const { flow, backend, now, lent } = await voice([], { lendVoice: OUT })
    await flow.lend()
    backend.answers.lendVoice = LENT
    await taps(flow)
    await flow.signedIn()
    expect(lent()).toHaveLength(1)
    expect(now()).toMatchObject({ doing: 'nothing', trouble: null })
    flow.close()
  })

  it('it is taken back when they had pressed that, and never lent instead', async () => {
    const { flow, backend, now, lent, takenBack } = await voice([], { takeVoiceBack: OUT })
    await flow.takeBack()
    expect(now()).toMatchObject({ trouble: 'signed_out' })
    backend.answers.takeVoiceBack = yes({ done: true })
    backend.answers.seeVoice = yes({ voice: null })
    await flow.signedIn()
    expect([lent(), takenBack()]).toEqual([[], 2])
    expect(now()).toMatchObject({ lent: null, doing: 'taken_back' })
    flow.close()
  })

  it('nothing is taken back when they changed something since', async () => {
    const { flow, backend, now, lent, takenBack } = await voice([], { takeVoiceBack: OUT })
    await flow.takeBack()
    flow.choose('cousins' as never)
    backend.answers.takeVoiceBack = yes({ done: true })
    await flow.signedIn()
    expect([lent(), takenBack()]).toEqual([[], 1])
    expect(now()).toMatchObject({ doing: 'nothing', trouble: null })
    flow.close()
  })
})
