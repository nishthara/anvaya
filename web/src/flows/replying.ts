import type { Circle, HasReplies, MediaId, Reply } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { PutFile } from '../recording/outbox'
import { createAsChosen } from './as-chosen'
import { createFilesUp } from './files-up'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import type { InMessage } from './in-message'
import { troubleWith } from './page'
import type { PageTrouble, Refused } from './page'
import { createPlayer } from './player'
import type { PlayerState, Sound } from './player'
import { createRecorder, isListening } from './recorder'
import type { Listen, RecorderState } from './recorder'
import { newSendId } from './sharing'
import { together } from './together'

/** Why a reply hasn't gone. What they recorded or typed is still there. */
export type ReplyingTrouble =
  | 'offline'
  /** Let them sign in on top of this page, then `signedIn`. */
  | 'signed_out'
  /** They haven't agreed yet that what they share is checked first. Say it, then `agree`. */
  | 'check_needed'
  /** The same was taken out there. */
  | 'taken_out'
  | 'enough_today'
  | 'too_many_files'
  | 'storage_full'
  | 'too_long'
  /** It arrived as it was before they changed it. Lead them to it. */
  | 'already_sent'
  /** What they reply to isn't there for them any more, or this was sent and deleted since. */
  | 'not_open'
  | 'failed'

const TROUBLE: Partial<Record<Refused, ReplyingTrouble>> = {
  offline: 'offline',
  sign_in_required: 'signed_out',
  check_needed: 'check_needed',
  taken_out: 'taken_out',
  too_many_tries: 'enough_today',
  too_many_files: 'too_many_files',
  storage_full: 'storage_full',
  too_long_to_share: 'too_long',
  already_sent: 'already_sent',
  not_found: 'not_open',
}
const troubleOf = (error: Refused): ReplyingTrouble => TROUBLE[error] ?? 'failed'

/** `files` is always empty, so that `inMessage` can say what goes. */
interface Written extends InMessage {
  recorder: RecorderState
  secondsAllowed: number
  /** `what` is `mine`. */
  sound: PlayerState
}
interface Sending {
  /** It goes there only. Say so, and never who will see it. */
  circle: Pick<Circle, 'id' | 'name'>
  sending: boolean
  trouble: ReplyingTrouble | null
}
export type ReplyingState =
  | { show: 'loading' }
  /** `not_found` also when they aren't in that circle, or what they reply to isn't there. */
  | { show: PageTrouble }
  | (Written & Sending & { show: 'writing' })
  /** Lead them back to what they replied to. Their reply stands there, and says what it still waits for. */
  | { show: 'sent'; reply: Reply }

export interface ReplyingFlow extends Flow<ReplyingState> {
  open: () => Promise<void>
  close: () => void
  write: (words: string) => void
  record: () => Promise<void>
  stop: () => Promise<void>
  playBack: () => void
  quiet: () => void
  recordAgain: () => void
  /** Both go when both are there. */
  send: () => Promise<void>
  agree: () => Promise<void>
  /** At `signed_out`, once they are in again. It goes only when nothing was changed since. */
  signedIn: () => Promise<void>
}

export interface ReplyingNeeds {
  call: Call
  to: HasReplies
  circleId: Circle['id']
  put: PutFile
  listen: Listen
  sound: () => Sound
}

export const isReadyToReply = ({ recorder, words }: Pick<Written, 'recorder' | 'words'>) =>
  !isListening(recorder) && (recorder.is === 'recorded' || words.trim() !== '')

type Held = Exclude<ReplyingState, { show: 'writing' }> | (Sending & { show: 'writing'; words: string })

export function createReplying({ call, to, circleId, put, listen, sound }: ReplyingNeeds): ReplyingFlow {
  const held = hold<Held>({ show: 'loading' })
  const player = createPlayer(sound)
  const filesUp = createFilesUp(call, put)
  /** The same whenever this is sent again, so what did arrive without an answer never goes twice. */
  const sendId = newSendId()
  let secondsAllowed = 0
  const recorder = createRecorder(() => secondsAllowed, listen)
  const state = madeOf([held, recorder, player], (): ReplyingState => {
    const now = held.now()
    if (now.show !== 'writing') return now
    return { ...now, recorder: recorder.now(), secondsAllowed, sound: player.now(), files: [] }
  })

  const writing = () => {
    const now = state.now()
    return now.show === 'writing' ? now : null
  }
  const change = (more: Partial<Sending & { words: string }>) => {
    const now = held.now()
    if (now.show === 'writing') held.set({ ...now, ...more })
  }
  const isSending = () => writing()?.sending ?? false
  /** Nothing of what goes changes while it goes. */
  const isClosed = () => !writing() || isSending()

  let loading: Promise<void> | null = null
  async function load(): Promise<void> {
    held.set({ show: 'loading' })
    const seen = call('seeReplies', { circleId, ...to })
    const all = await together(call('seeCircles', {}), call('seeLimits', {}), seen)
    const circle = all.ok ? all.data[0].items.find(({ id }) => id === circleId) : undefined
    if (!all.ok || !circle) {
      held.set({ show: all.ok ? 'not_found' : troubleWith(all.error) })
      return
    }
    secondsAllowed = all.data[1].messageSeconds
    held.set({ show: 'writing', words: '', circle, sending: false, trouble: null })
  }

  async function recordingUp(): Promise<Result<MediaId | null>> {
    const heard = recorder.now()
    if (heard.is !== 'recorded') return { ok: true, data: null }
    const { audio: file, contentType } = heard.recording
    const sent = await filesUp.send([{ kind: 'voice', file, contentType }], 'reply')
    return sent.ok ? { ok: true, data: sent.data[0] ?? null } : sent
  }

  async function send(): Promise<void> {
    const now = writing()
    if (!now || now.sending || !isReadyToReply(now)) return
    asChosen.press()
    player.stop()
    change({ sending: true, trouble: null })
    const recording = await recordingUp()
    const sent = recording.ok
      ? await call('sendReply', { circleId, to, text: now.words.trim() || null, recordingId: recording.data, sendId })
      : recording
    if (sent.ok) {
      held.set({ show: 'sent', reply: sent.data })
      return
    }
    // The recording may have been cleared meanwhile. Next time it goes up again.
    if (sent.error === 'invalid_request') filesUp.forget()
    change({ sending: false, trouble: troubleOf(sent.error) })
  }

  const asChosen = createAsChosen<ReplyingTrouble>({
    ...{ isSending, send, change, troubleOf },
    chosen() {
      const now = writing()
      if (!now || !isReadyToReply(now)) return null
      return [now.words, now.recorder.is === 'recorded' ? now.recorder.recording : null]
    },
  })

  return {
    ...{ now: state.now, watch: state.watch, send },
    async open() {
      const { show } = held.now()
      if (show !== 'writing' && show !== 'sent') await (loading ??= load().finally(() => (loading = null)))
    },
    close() {
      recorder.close()
      player.stop()
    },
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
      recorder.put(null)
    },
    agree: () => asChosen.after(() => call('agree', {})),
    signedIn: asChosen.signedIn,
  }
}
