import type { Recording } from '../recording/microphone'
import { hold } from './held'
import type { Flow } from './held'

/** `startRecording` in a browser. Tests bring their own. */
export type Listen = () => Promise<() => Promise<Recording>>

export type RecorderState =
  /** `tooShort` after two quick taps, which nobody means as a recording. */
  | { is: 'empty'; tooShort: boolean }
  /** The phone is asking whether we may listen. */
  | { is: 'asking' }
  | { is: 'recording'; seconds: number; secondsLeft: number }
  /** `seconds` is left out for what the phone had kept. */
  | { is: 'recorded'; recording: Recording; seconds?: number }
  | { is: 'no_microphone' }

/** Also while the phone still asks whether it may, because a recording can begin at any moment then. */
export const isListening = ({ is }: RecorderState) => is === 'asking' || is === 'recording'

export interface Recorder extends Flow<RecorderState> {
  start: () => Promise<void>
  /** While the phone still asks, it takes back that they wanted to record. */
  stop: () => Promise<void>
  /** Throws away what was recorded, or puts back what the phone had kept. */
  put: (recording: Recording | null) => void
  /** Closes the microphone and keeps nothing. */
  close: () => void
}

const SHORTEST_MS = 1000
const LOOK_EVERY_MS = 200

/** `seconds` is how long it may be. It then stops by itself, and nothing is lost. */
export function createRecorder(seconds: () => number, listen: Listen): Recorder {
  const state = hold<RecorderState>({ is: 'empty', tooShort: false })
  let running: { finish: () => Promise<Recording>; startedAt: number; timer: ReturnType<typeof setInterval> } | null =
    null
  let latest = 0

  function look(): void {
    if (!running) return
    const passed = Math.floor((Date.now() - running.startedAt) / 1000)
    const secondsLeft = Math.max(0, seconds() - passed)
    const before = state.now()
    if (before.is !== 'recording' || before.seconds !== passed) {
      state.set({ is: 'recording', seconds: passed, secondsLeft })
    }
    if (secondsLeft === 0) void stop()
  }

  async function start(): Promise<void> {
    if (running || state.now().is === 'asking') return
    const mine = (latest += 1)
    state.set({ is: 'asking' })
    try {
      const finish = await listen()
      if (mine !== latest) {
        await finish()
        return
      }
      running = { finish, startedAt: Date.now(), timer: setInterval(look, LOOK_EVERY_MS) }
      look()
    } catch {
      if (mine === latest) state.set({ is: 'no_microphone' })
    }
  }

  async function stop(): Promise<void> {
    if (state.now().is === 'asking') close()
    if (!running) return
    const { finish, startedAt, timer } = running
    running = null
    clearInterval(timer)
    const mine = latest
    const lasted = Date.now() - startedAt
    try {
      const recording = await finish()
      if (mine !== latest) return
      state.set(
        lasted < SHORTEST_MS
          ? { is: 'empty', tooShort: true }
          : { is: 'recorded', recording, seconds: Math.floor(lasted / 1000) },
      )
    } catch {
      if (mine === latest) state.set({ is: 'no_microphone' })
    }
  }

  function leave(): void {
    latest += 1
    if (!running) return
    clearInterval(running.timer)
    running.finish().catch(() => null)
    running = null
  }

  function close(): void {
    leave()
    if (state.now().is !== 'recorded') state.set({ is: 'empty', tooShort: false })
  }

  return {
    now: state.now,
    watch: state.watch,
    start,
    stop,
    put(recording) {
      leave()
      state.set(recording ? { is: 'recorded', recording } : { is: 'empty', tooShort: false })
    },
    close,
  }
}
