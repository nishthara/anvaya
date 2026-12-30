import type { PersonId } from '@anvaya/shared'

/** Who has signed out in this browser, and when. */
export interface Left {
  whose: PersonId
  at: number
}

/** The other tabs of this browser that have Anvaya open. */
export interface OpenTabs {
  tell: (left: Left) => void
  /** A tab that sleeps hears it once it wakes up. */
  hear: (heard: (left: Left) => void) => void
}

/** Without it, as in an old browser, each tab hears it from the backend once it asks for something. */
export function createOpenTabs(): OpenTabs {
  if (!('BroadcastChannel' in globalThis) || !('document' in globalThis))
    return { tell: () => undefined, hear: () => undefined }
  const channel = new BroadcastChannel('anvaya.signed-out')
  return {
    tell(left) {
      channel.postMessage(left)
    },
    hear(heard) {
      channel.addEventListener('message', ({ data }: MessageEvent<Left>) => {
        heard(data)
      })
    },
  }
}
