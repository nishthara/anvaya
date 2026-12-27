import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createListening } from '../../web/src/helper/listening'
import { fakeMicrophone } from '../support/flows'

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
