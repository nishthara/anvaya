import type { Recording } from '../recording/microphone'

export interface ListeningNeeds {
  /** Opens the microphone, and gives back how to close it. */
  record: () => Promise<() => Promise<Recording>>
  /** How loud it is now, from 0 to 1. */
  loudness: () => number
  /** Told whenever the screen has to change. */
  changed: (isListening: boolean) => void
  heard: (clip: Recording) => void
}

const LOOK_EVERY_MS = 200
const SILENCE_MS = 3000
/** Saaras takes 30 seconds at once. */
const LONGEST_MS = 28_000
/** Quieter than this is a room with nobody talking. */
const QUIET = 0.05

/** The helper's button. The microphone is open only between two presses, and closes by itself after a silence. */
export function createListening({ record, loudness, changed, heard }: ListeningNeeds) {
  let opening: Promise<void> | null = null
  let hasLeft = false
  let stop: (() => Promise<void>) | null = null
  let leave: (() => void) | null = null

  async function start(): Promise<void> {
    const close = await record()
    // They left while the phone still asked whether we may listen.
    if (hasLeftMeanwhile()) {
      close().catch(() => null)
      return
    }
    let listened = 0
    let quiet = 0
    const looking = setInterval(() => {
      listened += LOOK_EVERY_MS
      quiet = loudness() < QUIET ? quiet + LOOK_EVERY_MS : 0
      if (quiet >= SILENCE_MS || listened >= LONGEST_MS) void stop?.()
    }, LOOK_EVERY_MS)
    const ends = () => {
      stop = leave = null
      clearInterval(looking)
      changed(false)
    }
    leave = () => {
      ends()
      close().catch(() => null)
    }
    stop = async () => {
      clearInterval(looking)
      // It takes a moment to close. A second tap opens no other one meanwhile.
      stop = () => Promise.resolve()
      leave = null
      heard(await close().finally(ends))
    }
    changed(true)
  }

  const hasLeftMeanwhile = () => hasLeft

  return {
    /** Closes the microphone. Nobody hears what they said, and it is kept nowhere. */
    close(): void {
      hasLeft = true
      leave?.()
    },
    /** Starts listening, or stops. Throws when the microphone is not allowed. */
    async press(): Promise<void> {
      if (stop) {
        await stop()
        return
      }
      hasLeft = false
      // The phone asks once, also when they left meanwhile and came back.
      opening ??= start().finally(() => {
        opening = null
      })
      await opening
    },
  }
}
