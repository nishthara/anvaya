import type { Check, Member, Thread, ThreadId, Turn } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { Recording } from '../recording/microphone'
import type { DraftStore, PutFile } from '../recording/outbox'
import { createAsChosen } from './as-chosen'
import { inMemoryIfNeeded } from './drafts'
import { hold } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble, Refused } from './page'
import { createPlayer, voiceOf, whyNoSound } from './player'
import type { PlayerState, Sound } from './player'
import { createRecorder } from './recorder'
import type { Listen, RecorderState } from './recorder'
import { asRead } from './their-words'
import { together } from './together'
import { untilReady } from './until-ready'
import { createUploads } from './upload'

/** Why a story hasn't arrived. The recording is still there, also after a reload. */
export type TellTrouble =
  | 'offline'
  /** Let them sign in on top of this page, then `signedIn`. */
  | 'signed_out'
  /** They haven't agreed yet that what they share is checked first. Say it, then `agree`. */
  | 'check_needed'
  /** Whoever asked may not have said "Yes, that's them" yet. It works later. */
  | 'not_open'
  /** What they told before in this conversation is still being checked. */
  | 'being_checked'
  | 'too_many_files'
  | 'storage_full'
  | 'said_not_them'
  | 'you_blocked_them'
  | 'failed'

const TROUBLE: Partial<Record<Refused, TellTrouble>> = {
  offline: 'offline',
  sign_in_required: 'signed_out',
  check_needed: 'check_needed',
  not_found: 'not_open',
  still_working: 'being_checked',
  too_many_files: 'too_many_files',
  storage_full: 'storage_full',
  said_not_them: 'said_not_them',
  you_blocked_them: 'you_blocked_them',
}

export type TellState =
  | { show: 'loading' }
  | { show: PageTrouble }
  /** Somebody else was asked, or the story is there already. `useListen` shows it. */
  | { show: 'nothing_to_tell' }
  | {
      show: 'question'
      thread: Thread
      question: Turn
      /** The same with its words in their language, which came since. Offer `showTheirWords`, below all else. */
      late: Turn | null
      /** For `nameIn`. Empty when they couldn't be asked for. */
      members: Member[]
      recorder: RecorderState
      secondsAllowed: number
      /** "May Anvaya write this down and translate it?" Null until they have answered. */
      aiAllowed: boolean | null
      /** False when they answered it before, for everything they tell. Then don't ask. */
      mayAskAi: boolean
      sending: boolean
      trouble: TellTrouble | null
      /** `what` is `question`, `read_aloud` or `mine`. */
      sound: PlayerState
    }
  /** `check` is why nobody else can hear it yet. Null when they can. */
  | { show: 'sent'; thread: Thread; members: Member[]; check: Check | null }

export interface TellFlow extends Flow<TellState> {
  open: () => Promise<void>
  close: () => void
  /** The original voice, or else the reading by AI. Nothing when there is neither. */
  playQuestion: () => Promise<void>
  /** Made by AI: say so. */
  playReadAloud: () => Promise<void>
  playMine: () => Promise<void>
  showTheirWords: () => void
  quiet: () => void
  record: () => Promise<void>
  stop: () => Promise<void>
  recordAgain: () => Promise<void>
  allowAi: (allowed: boolean) => void
  send: () => Promise<void>
  agree: () => Promise<void>
  /** At `signed_out`, once they are in again. It goes only when nothing was changed since. */
  signedIn: () => Promise<void>
}

export interface TellNeeds {
  call: Call
  threadId: ThreadId
  drafts: DraftStore
  put: PutFile
  listen: Listen
  sound: () => Sound
}

type Telling = Extract<TellState, { show: 'question' }>
/** After that nothing comes any more, mostly because nobody said yes to AI. */
const JUST_ASKED_MS = 5 * 60_000
const isJustAsked = ({ createdAt }: Turn) => Date.now() - new Date(createdAt).getTime() < JUST_ASKED_MS
const questionIn = ({ turns }: Thread) => turns.find(({ kind }) => kind === 'question')

/** For somebody who was asked and has an account. Whoever holds a private link has `createAnswer`. */
export function createTell({ call, threadId, drafts, put, listen, sound }: TellNeeds): TellFlow {
  const state = hold<TellState>({ show: 'loading' })
  const store = inMemoryIfNeeded(drafts)
  const uploads = createUploads(call, put)
  const player = createPlayer(sound)
  let secondsAllowed = 0
  const recorder = createRecorder(() => secondsAllowed, listen)
  let watching: (() => void)[] = []
  /** Under their own name, so nobody else who signs in on this phone finds it. */
  let key = ''
  let kept: Recording | null = null

  const change = (more: Partial<Omit<Telling, 'show'>>) => {
    const before = state.now()
    if (before.show === 'question') state.set({ ...before, ...more })
  }

  const isSending = () => {
    const now = state.now()
    return now.show === 'question' && now.sending
  }

  function heard(): void {
    const now = recorder.now()
    change({ recorder: now })
    if (now.is !== 'recorded' || now.recording === kept) return
    kept = now.recording
    const { audio, contentType } = kept
    // Nothing is sent by itself from here, so what they say about AI isn't kept with it.
    void store.save(key, { recording: audio, contentType, aiAllowed: false, uploadedAs: null })
  }

  let loading: Promise<void> | null = null

  async function open(): Promise<void> {
    if (watching.length === 0) {
      watching = [
        recorder.watch(heard),
        player.watch(() => {
          change({ sound: player.now() })
        }),
      ]
    }
    const { show } = state.now()
    if (show !== 'question' && show !== 'sent') await (loading ??= load().finally(() => (loading = null)))
    void lookForTheirWords()
  }

  let isLooking = false
  /** They are made a moment after it was asked. Nobody can say whether they will be, so this gives up. */
  async function lookForTheirWords(): Promise<void> {
    const goesOn = () => watching.length > 0 && state.now().show === 'question'
    const now = state.now()
    if (isLooking || now.show !== 'question' || now.question.readAloud || now.late) return
    if (!isJustAsked(now.question)) return
    isLooking = true
    const seen = await untilReady(() => call('seeThread', { threadId }), {
      ...{ goesOn, notYet: () => undefined },
      isNotYet: (answer) => !answer.ok || !questionIn(answer.data)?.readAloud,
    })
    isLooking = false
    const late = seen?.ok ? questionIn(seen.data) : undefined
    if (late && asRead(late).isByAi) change({ late })
  }

  async function load(): Promise<void> {
    state.set({ show: 'loading' })
    const all = await together(
      ...[call('seeProfile', {}), call('seeThread', { threadId })],
      ...[call('seeLimits', {}), call('seeConsents', {})],
    )
    if (!all.ok) {
      state.set({ show: troubleWith(all.error) })
      return
    }
    const [me, thread, limits, consents] = all.data
    const question = questionIn(thread)
    const isTold = thread.turns.some(({ kind }) => kind === 'story')
    if (!question || isTold || thread.teller.personId !== me.id) {
      state.set({ show: 'nothing_to_tell' })
      return
    }
    secondsAllowed = limits.storySeconds
    const circle = await call('seeCircle', { circleId: thread.circleId })
    key = `tell-${me.id}-${threadId}`
    const draft = await store.load(key)
    if (draft) recorder.put((kept = { audio: draft.recording, contentType: draft.contentType }))
    const answered = consents.items.find(({ kind }) => kind === 'ai_processing')
    state.set({
      ...{ show: 'question', thread, question, late: null, members: circle.ok ? circle.data.members : [] },
      ...{ recorder: recorder.now(), secondsAllowed, sound: player.now(), sending: false, trouble: null },
      ...{ aiAllowed: answered?.granted ?? null, mayAskAi: !answered },
    })
  }

  async function send(): Promise<void> {
    const telling = state.now()
    if (telling.show !== 'question' || telling.sending) return
    const { recorder: now, aiAllowed, mayAskAi, thread, members } = telling
    if (now.is !== 'recorded' || aiAllowed === null) return
    asChosen.press()
    player.stop()
    change({ sending: true, trouble: null })
    const told = await deliver(now.recording, mayAskAi ? aiAllowed : null)
    if (!told.ok) {
      change({ sending: false, trouble: TROUBLE[told.error] ?? 'failed' })
      return
    }
    await store.remove(key)
    state.set({ show: 'sent', thread, members, check: told.data.check ?? null })
    await call('markHeard', { threadId, turnId: told.data.id })
  }

  /** What they say about AI goes first, because a story that arrives before a yes is never written down. */
  async function deliver(recording: Recording, aiAllowed: boolean | null): Promise<Result<Turn>> {
    if (aiAllowed !== null) {
      const said = await call('setConsent', { kind: 'ai_processing', granted: aiAllowed })
      if (!said.ok) return said
    }
    return uploads.use(recording, (audioId) => call('reply', { threadId, said: { kind: 'audio', audioId } }))
  }

  const playReadAloud = async () => {
    await player.play('read_aloud', async () => {
      // Its address lasts for minutes, and the reading may have come meanwhile.
      const seen = await call('seeThread', { threadId })
      if (!seen.ok) return { why: whyNoSound(seen.error) }
      const url = questionIn(seen.data)?.readAloud?.url
      return url ? { url } : { why: 'still_working' }
    })
  }

  const asChosen = createAsChosen({
    ...{ isSending, send, change, troubleOf: (error: Refused) => TROUBLE[error] ?? 'failed' },
    chosen() {
      const now = state.now()
      if (now.show !== 'question' || now.recorder.is !== 'recorded' || now.aiAllowed === null) return null
      return [now.recorder, now.aiAllowed]
    },
  })

  return {
    now: state.now,
    watch: state.watch,
    open,
    close() {
      recorder.close()
      player.stop()
      for (const leave of watching.splice(0)) leave()
    },
    async playQuestion() {
      const telling = state.now()
      if (telling.show !== 'question') return
      const { id: turnId, hasAudio, readAloud } = telling.question
      if (!hasAudio) {
        if (readAloud) await playReadAloud()
        return
      }
      await player.play('question', voiceOf(call, turnId))
    },
    playReadAloud,
    async playMine() {
      const now = recorder.now()
      if (now.is === 'recorded') await player.play('mine', now.recording.audio)
    },
    showTheirWords() {
      const now = state.now()
      if (now.show === 'question' && now.late) change({ question: now.late, late: null })
    },
    quiet: player.stop,
    async record() {
      if (state.now().show !== 'question' || isSending()) return
      player.stop()
      await recorder.start()
    },
    stop: recorder.stop,
    async recordAgain() {
      if (isSending()) return
      player.stop()
      uploads.forget()
      recorder.put(null)
      await store.remove(key)
    },
    allowAi(aiAllowed) {
      const now = state.now()
      if (now.show === 'question' && now.mayAskAi && !now.sending) change({ aiAllowed })
    },
    send,
    agree: () => asChosen.after(() => call('agree', {})),
    signedIn: asChosen.signedIn,
  }
}
