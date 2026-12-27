import { vi } from 'vitest'
import { createTalk } from '../../web/src/flows/helper'
import { fakeMicrophone, fakeSound, scripted, yes } from './flows'

/** What the helper answers, with whatever a test wants in it. */
export const reply = (more: object = {}) => ({
  ...{ says: 'What now?', speech: btoa('sound'), wants: 'words' },
  ...{ choices: [], pending: null, news: [], open: null, ...more },
})
const HELLO = () =>
  yes({ ...reply({ says: 'Hello.' }), conversationId: 'c1', endsAt: new Date(Date.now() + 600_000).toISOString() })
export const MEERA = { kind: 'letter', personId: 'meera', name: 'Meera', circleId: 'home', circleName: 'Home' }
export const settles = () => vi.advanceTimersByTimeAsync(0)

/** Somebody who talks to the helper on their phone. Needs the clock of the test. */
export function phone(answers: object = {}) {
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
