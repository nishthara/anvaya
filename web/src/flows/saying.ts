import type { ThreadId, Turn, Input } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { Recording } from '../recording/microphone'
import type { PutFile } from '../recording/outbox'
import { hold } from './held'
import type { Flow } from './held'
import { createPlayer } from './player'
import type { Player, PlayerState, Sound } from './player'
import { createRecorder, isListening } from './recorder'
import type { Listen, RecorderState } from './recorder'
import { createUploads } from './upload'

/** What somebody says about a story, spoken or typed. */
export interface Saying {
  /** Typed instead of spoken. What was spoken goes first. */
  words: string
  recorder: RecorderState
  secondsAllowed: number
  /** "May Anvaya write this down?" Null until they have answered, and asked only for a recording while `mayAskAi`. */
  aiAllowed: boolean | null
  mayAskAi: boolean
  /** `what` is `mine`. */
  sound: PlayerState
}

export interface SayingNeeds {
  call: Call
  threadId: ThreadId
  put: PutFile
  listen: Listen
  sound: () => Sound
}

/** What a screen calls while somebody says it. */
export interface SayingActs {
  write: (words: string) => void
  record: () => Promise<void>
  stop: () => Promise<void>
  playBack: () => void
  quiet: () => void
  recordAgain: () => void
  allowAi: (allowed: boolean) => void
}

type Said = Input<'reply'>['said']
interface SayingFlow extends Flow<Saying> {
  acts: SayingActs
  /** For what else is heard on that page, because only one thing plays at a time. */
  player: Player
  /** What this phone had kept. */
  putBack: (kept: { recording: Recording | null; words: string }) => void
  /** Asks what they said about AI, and how long they may talk. */
  load: () => Promise<Result<unknown>>
  /** The recording goes up first, and only once. */
  deliver: (ask: (said: Said) => Promise<Result<Turn>>) => Promise<Result<Turn>>
  close: () => void
}

/** A recording also needs their yes or no to AI. */
export const isReadyToAdd = ({ recorder, words, aiAllowed }: Pick<Saying, 'recorder' | 'words' | 'aiAllowed'>) =>
  recorder.is === 'recorded' ? aiAllowed !== null : !isListening(recorder) && words.trim() !== ''

/** All that it depends on, for `createAsChosen`. */
export const whatIsSaid = (now: Saying) =>
  isReadyToAdd(now) ? [now.recorder.is === 'recorded' ? now.recorder : null, now.words, now.aiAllowed] : null

/** Once it `isClosed`, which it also is while it goes, nothing of what they said changes. */
export function createSaying({ call, put, listen, sound }: SayingNeeds, isClosed: () => boolean): SayingFlow {
  const player = createPlayer(sound)
  const uploads = createUploads(call, put)
  let secondsAllowed = 0
  const recorder = createRecorder(() => secondsAllowed, listen)
  const state = hold<Saying>({
    ...{ words: '', recorder: recorder.now(), secondsAllowed, aiAllowed: null, mayAskAi: false },
    sound: player.now(),
  })
  const change = (more: Partial<Saying>) => {
    state.set({ ...state.now(), ...more })
  }
  recorder.watch(() => {
    change({ recorder: recorder.now() })
  })
  player.watch(() => {
    change({ sound: player.now() })
  })

  return {
    now: state.now,
    watch: state.watch,
    player,
    putBack({ recording, words }) {
      if (recording) recorder.put(recording)
      change({ words })
    },
    async load() {
      const [limits, consents] = await Promise.all([call('seeLimits', {}), call('seeConsents', {})])
      if (!limits.ok) return limits
      if (!consents.ok) return consents
      secondsAllowed = limits.data.storySeconds
      const answered = consents.data.items.find(({ kind }) => kind === 'ai_processing')
      change({ secondsAllowed, aiAllowed: answered?.granted ?? null, mayAskAi: !answered })
      return limits
    },
    async deliver(ask) {
      const { recorder: heard, words, aiAllowed, mayAskAi } = state.now()
      if (heard.is !== 'recorded') return ask({ kind: 'text', text: words.trim() })
      // It goes first, because a recording that arrives before a yes is never written down.
      if (mayAskAi && aiAllowed !== null) {
        const said = await call('setConsent', { kind: 'ai_processing', granted: aiAllowed })
        if (!said.ok) return said
      }
      return uploads.use(heard.recording, (audioId) => ask({ kind: 'audio', audioId }))
    },
    close() {
      recorder.close()
      player.stop()
    },
    acts: {
      write(words) {
        if (!isClosed()) change({ words })
      },
      async record() {
        if (isClosed()) return
        player.stop()
        await recorder.start()
      },
      stop: recorder.stop,
      playBack() {
        const heard = recorder.now()
        if (heard.is === 'recorded') void player.play('mine', heard.recording.audio)
      },
      quiet: player.stop,
      recordAgain() {
        if (isClosed()) return
        player.stop()
        uploads.forget()
        recorder.put(null)
      },
      allowAi(aiAllowed) {
        if (!isClosed()) change({ aiAllowed })
      },
    },
  }
}
