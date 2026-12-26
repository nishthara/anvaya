import type { EndpointName } from '@anvaya/shared'
import { vi } from 'vitest'
import { scripted } from './flows'

/** A backend whose answers to these come only once they are let go. */
export function heldBack(slow: EndpointName[], answers: Parameters<typeof scripted>[0]) {
  const backend = scripted(answers)
  let letGo = (): void => undefined
  const waits = new Promise<void>((resolve) => (letGo = resolve))
  const call: typeof backend.call = async (name, input) => {
    if (slow.includes(name)) await waits
    return backend.call(name, input)
  }
  const inputs = (name: EndpointName) => backend.asked.filter((one) => one.name === name).map(({ input }) => input)
  return { ...backend, call, letGo, inputs }
}

/** Two seconds, with fake timers. */
export async function says(flow: { record: () => Promise<void>; stop: () => Promise<void> }) {
  await flow.record()
  await vi.advanceTimersByTimeAsync(2000)
  await flow.stop()
}
