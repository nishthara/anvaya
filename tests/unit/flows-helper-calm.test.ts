import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createTalk } from '../../web/src/flows/helper'
import { fakeMicrophone, fakeSound, no, scripted, yes } from '../support/flows'
import { MEERA, phone, reply, settles } from '../support/talking-phone'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('never says that it isn’t listening while the microphone is open, also when nobody can be reached', async () => {
  const { flow, begins, says, microphone } = phone()
  await begins()
  await says({ wants: 'recording', for: MEERA })
  await flow.press()
  expect([microphone.isOpen, flow.now()]).toMatchObject([true, { is: 'listening' }])
  flow.kept.cover()
  expect(microphone.isOpen).toBe((flow.now() as { is: string }).is === 'listening')
  flow.close()
})

it('can be pressed again when the phone says no after they had left and come back', async () => {
  const microphone = fakeMicrophone()
  const sound = fakeSound()
  let refuse = (): void => undefined
  const hello = { ...reply(), conversationId: 'c1', endsAt: new Date(Date.now() + 600_000).toISOString() }
  const { call } = scripted({
    ...{ seeHelper: yes({ isThere: true }), startHelper: yes(hello), endHelper: yes({}) },
  })
  let isFirst = true
  const flow = createTalk({
    ...{ call, put: () => Promise.resolve(true), sound: () => sound },
    ear: () => ({
      loudness: () => 1,
      record: () => {
        if (!isFirst) return microphone.listen()
        isFirst = false
        return new Promise((_, reject) => {
          refuse = () => {
            reject(new Error('No'))
          }
        })
      },
    }),
  })
  await flow.open()
  void flow.press()
  await settles()
  sound.end()
  await settles()
  expect(flow.now()).toMatchObject({ is: 'opening' })
  flow.quiet()
  void flow.press()
  await settles()
  refuse()
  await settles()
  expect(flow.now()).toMatchObject({ is: 'ready' })
  flow.close()
})

it('keeps nothing on the page of what it said once they are signed out', async () => {
  const { flow, begins, says, backend } = phone()
  await begins()
  await says({ says: 'There is nothing new from Raman.' })
  const out = no('sign_in_required')
  Object.assign(backend.answers, { seeHelper: out, seeCircles: out, seeNews: out })
  flow.kept.look(true)
  await settles()
  expect(JSON.stringify(flow.now())).not.toContain('Raman')
  flow.close()
})

it('sends nothing of what they said when they leave the page while the microphone still closes', async () => {
  const { flow, begins, microphone, backend } = phone()
  await begins()
  await vi.advanceTimersByTimeAsync(2000)
  void flow.press()
  flow.close()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(microphone.isOpen).toBe(false)
  expect([backend.times('startUpload'), backend.times('tellHelper'), backend.times('endHelper')]).toEqual([0, 0, 1])
})
