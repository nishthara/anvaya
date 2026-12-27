import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createListening } from '../../web/src/helper/listening'
import { fakeMicrophone, VOICE } from '../support/flows'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

function listening(record: Parameters<typeof createListening>[0]['record']) {
  const heard: unknown[] = []
  const shown: boolean[] = []
  const button = createListening({
    ...{ record, loudness: () => 1 },
    ...{ changed: (is) => shown.push(is), heard: (clip) => heard.push(clip) },
  })
  return { button, heard, shown }
}

it('closes the microphone when they leave, and nobody hears what they said', async () => {
  const microphone = fakeMicrophone()
  const { button, heard, shown } = listening(microphone.listen)
  await button.press()
  expect(microphone.isOpen).toBe(true)
  button.close()
  await vi.advanceTimersByTimeAsync(60_000)
  expect([microphone.isOpen, heard, shown]).toEqual([false, [], [true, false]])
  expect(vi.getTimerCount()).toBe(0)
})

it('closes it at once when the phone allows it only after they have left', async () => {
  const microphone = fakeMicrophone()
  let allow = (): void => undefined
  const allowed = new Promise<void>((resolve) => (allow = resolve))
  const { button, heard, shown } = listening(() => allowed.then(microphone.listen))
  const pressed = button.press()
  button.close()
  allow()
  await pressed
  expect([microphone.isOpen, heard, shown]).toEqual([false, [], []])
  await button.press()
  expect(microphone.isOpen).toBe(true)
  button.close()
})

/** A phone whose microphone needs a moment to close, as real ones do. */
function slowToClose(loudness = 1) {
  const microphone = { opened: 0, isOpen: false }
  const heard: unknown[] = []
  const shown: boolean[] = []
  const button = createListening({
    record: () => {
      Object.assign(microphone, { opened: microphone.opened + 1, isOpen: true })
      return Promise.resolve(async () => {
        await new Promise((resolve) => setTimeout(resolve, 60))
        microphone.isOpen = false
        return VOICE
      })
    },
    ...{ loudness: () => loudness, changed: (is) => shown.push(is), heard: (clip) => heard.push(clip) },
  })
  return { button, microphone, heard, shown }
}

it('two quick taps on "I have said it" open no second microphone', async () => {
  const { button, microphone, heard, shown } = slowToClose()
  await button.press()
  void button.press()
  await vi.advanceTimersByTimeAsync(20)
  void button.press()
  await vi.advanceTimersByTimeAsync(1000)
  expect([microphone, heard.length, shown]).toEqual([{ opened: 1, isOpen: false }, 1, [true, false]])
  // And the next question is heard as ever.
  await button.press()
  expect(microphone).toEqual({ opened: 2, isOpen: true })
  button.close()
})

it('a tap just as the silence closes the microphone opens no second one', async () => {
  const { button, microphone, heard } = slowToClose(0)
  await button.press()
  await vi.advanceTimersByTimeAsync(3020)
  void button.press()
  await vi.advanceTimersByTimeAsync(1000)
  expect([microphone, heard.length]).toEqual([{ opened: 1, isOpen: false }, 1])
})

it('whoever comes back while the phone still asks, presses and says no, is told so', async () => {
  let refuse = (): void => undefined
  const asked = new Promise<never>((_, reject) => {
    refuse = () => {
      reject(new DOMException('No', 'NotAllowedError'))
    }
  })
  const { button } = listening(() => asked)
  const first = button.press().catch(() => 'no')
  button.close()
  const second = button.press().catch(() => 'no')
  refuse()
  expect(await Promise.all([first, second])).toEqual(['no', 'no'])
})
