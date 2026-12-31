import type { Check, Member, PersonId, Thread, Turn } from '@anvaya/shared'
import type { DraftStore } from '../recording/outbox'
import type { Result } from '../api/client'
import { createAsChosen } from './as-chosen'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble, Refused } from './page'
import { voiceOf, whyNoSound } from './player'
import { createSaying, isReadyToAdd, whatIsSaid } from './saying'
import type { Saying, SayingActs, SayingNeeds } from './saying'
import { createTellKept } from './tell-kept'
import type { Typed } from './tell-kept'
import { asRead, isBeingMade } from './their-words'
import { together } from './together'
import { untilReady } from './until-ready'

/** Why a story hasn't arrived. What they recorded or typed is still there, also after a reload. */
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
  /** What they sent first did arrive, and they changed something since. Lead to it. */
  | 'already_sent'
  | 'failed'

const TROUBLE: Partial<Record<Refused, TellTrouble>> = {
  offline: 'offline',
  sign_in_required: 'signed_out',
  check_needed: 'check_needed',
  not_found: 'not_open',
  taken_out: 'not_open',
  still_working: 'being_checked',
  too_many_files: 'too_many_files',
  storage_full: 'storage_full',
  said_not_them: 'said_not_them',
  you_blocked_them: 'you_blocked_them',
  already_sent: 'already_sent',
}

interface Asked {
  thread: Thread
  question: Turn
  /** The same with its words in their language, which came since. Offer `showTheirWords`, below all else. */
  late: Turn | null
  /** For `nameIn`. Empty when they couldn't be asked for. */
  members: Member[]
  sending: boolean
  trouble: TellTrouble | null
}

export type TellState =
  | { show: 'loading' }
  | { show: PageTrouble }
  /** Somebody else was asked, or the story is there already. `useListen` shows it. */
  | { show: 'nothing_to_tell' }
  /** The question isn't there for them any more. What they recorded or typed still is, on this phone. `sound.what` is `mine`. */
  | (Saying & { show: 'closed' })
  /** `sound.what` is `question`, `read_aloud` or `mine`. */
  | (Saying & Asked & { show: 'question' })
  /** `check` is why nobody else can hear it yet. Null when they can. */
  | { show: 'sent'; thread: Thread; members: Member[]; check: Check | null; isTyped: boolean }

export interface TellFlow extends Flow<TellState>, Omit<SayingActs, 'recordAgain'> {
  open: () => Promise<void>
  close: () => void
  /** The original voice, or else the reading by AI. Nothing when there is neither. */
  playQuestion: () => Promise<void>
  /** Made by AI: say so. */
  playReadAloud: () => Promise<void>
  showTheirWords: () => void
  recordAgain: () => Promise<void>
  send: () => Promise<void>
  agree: () => Promise<void>
  /** At `signed_out`, once they are in again. It goes only when nothing was changed since. */
  signedIn: () => Promise<void>
}

export interface TellNeeds extends SayingNeeds {
  drafts: DraftStore
  /** The same phone, for what they type. */
  typed: DraftStore<Typed>
}

type Held = Exclude<TellState, { show: 'question' | 'closed' }> | (Asked & { show: 'question' }) | { show: 'closed' }
const isOver = (error: Refused) => error === 'sign_in_required' || error === 'not_found'
const troubleOf = (error: Refused): TellTrouble => TROUBLE[error] ?? 'failed'
const questionIn = ({ turns }: Thread) => turns.find(({ kind }) => kind === 'question')

/** For somebody who was asked and has an account. Whoever holds a private link has `createAnswer`. */
export function createTell(needs: TellNeeds): TellFlow {
  const { call, threadId } = needs
  const held = hold<Held>({ show: 'loading' })
  const kept = createTellKept(needs.drafts, needs.typed, threadId)
  const isSending = () => {
    const now = held.now()
    return now.show === 'question' && now.sending
  }
  const saying = createSaying(needs, () => held.now().show !== 'question' || isSending())
  const { player, acts } = saying
  const state = madeOf([held, saying], (): TellState => {
    const now = held.now()
    if (now.show === 'question') return { ...saying.now(), ...now }
    return now.show === 'closed' ? { ...saying.now(), ...now } : now
  })
  saying.watch(() => {
    const { recorder } = saying.now()
    if (recorder.is === 'recorded') kept.keepRecording(recorder.recording)
  })
  let isOpen = false

  const change = (more: Partial<Asked>) => {
    const before = held.now()
    if (before.show === 'question') held.set({ ...before, ...more })
  }

  let loading: Promise<void> | null = null

  async function open(): Promise<void> {
    isOpen = true
    const { show } = held.now()
    if (show !== 'question' && show !== 'sent') await (loading ??= load().finally(() => (loading = null)))
    void lookForTheirWords()
  }

  let isLooking = false
  async function lookForTheirWords(): Promise<void> {
    const goesOn = () => isOpen && held.now().show === 'question'
    const now = held.now()
    if (isLooking || now.show !== 'question' || now.question.readAloud || now.late || !isBeingMade(now.question)) return
    isLooking = true
    const seen = await untilReady(() => call('seeThread', { threadId }), {
      ...{ goesOn, notYet: () => undefined },
      isNotYet: (answer) => (answer.ok ? isBeingMade(questionIn(answer.data)) : !isOver(answer.error)),
    })
    isLooking = false
    const late = seen?.ok ? questionIn(seen.data) : undefined
    if (late && asRead(late).isByAi) change({ late })
  }

  async function load(): Promise<void> {
    held.set({ show: 'loading' })
    const profile = call('seeProfile', {})
    const all = await together(profile, call('seeThread', { threadId }), saying.load())
    if (!all.ok) {
      const show = troubleWith(all.error)
      held.set({ show: show === 'not_found' && (await hasKept(await profile)) ? 'closed' : show })
      return
    }
    const [me, thread] = all.data
    const question = questionIn(thread)
    const told = thread.turns.find(({ kind }) => kind === 'story')
    if (!question || told || thread.teller.personId !== me.id) {
      if (told?.author.personId === me.id) await forgetWhatArrived(told)
      held.set({ show: 'nothing_to_tell' })
      return
    }
    const circle = await call('seeCircle', { circleId: thread.circleId })
    saying.putBack(await kept.load(me.id))
    held.set({
      ...{ show: 'question', thread, question, late: null, members: circle.ok ? circle.data.members : [] },
      ...{ sending: false, trouble: null },
    })
  }

  /** What they told before the question went. It can be sent once that is there again. */
  async function hasKept(me: Result<{ id: PersonId }>): Promise<boolean> {
    if (!me.ok) return false
    const mine = await kept.load(me.data.id)
    saying.putBack(mine)
    return mine.recording !== null || mine.words.trim() !== ''
  }

  /** They closed the page before they could hear that it had arrived. */
  async function forgetWhatArrived({ author, text }: Turn): Promise<void> {
    const { words } = await kept.load(author.personId)
    if (words.trim() === text) await kept.forgetWords()
  }

  async function send(): Promise<void> {
    const telling = state.now()
    if (telling.show !== 'question' || telling.sending || !isReadyToAdd(telling)) return
    const { thread, members } = telling
    const isTyped = telling.recorder.is !== 'recorded'
    asChosen.press()
    player.stop()
    change({ sending: true, trouble: null })
    // The same recording is known by itself. Of both, only one may ever go, also when the first one's answer was lost.
    const typed = isTyped ? kept.tries() : null
    const told = await saying.deliver((said) =>
      call('reply', { threadId, said, onlyAsStory: true, ...(typed && { sendId: typed.sendId }) }),
    )
    if (!told.ok) {
      const trouble = typed ? await whyNot(told.error, typed.wasTried) : troubleOf(told.error)
      change({ sending: false, trouble })
      return
    }
    await kept.forget()
    held.set({ show: 'sent', thread, members, check: told.data.check ?? null, isTyped })
    await call('markHeard', { threadId, turnId: told.data.id })
  }

  /** Words that were refused may have arrived before. They may have deleted it since, to tell it otherwise. */
  async function whyNot(error: Refused, wasTried: boolean): Promise<TellTrouble> {
    if (error !== 'not_found' && error !== 'already_sent') return troubleOf(error)
    const seen = await call('seeThread', { threadId })
    if (!seen.ok) return troubleOf(seen.error)
    // What is there isn't what they have here, so this stays on the phone.
    if (seen.data.turns.some(({ kind }) => kind === 'story')) return 'already_sent'
    // Nothing goes by itself. They press "send" once more.
    kept.startAnew()
    return wasTried || error === 'already_sent' ? 'failed' : 'not_open'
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
    ...{ isSending, send, change, troubleOf },
    chosen: () => whatIsSaid(saying.now()),
  })

  return {
    ...{ now: state.now, watch: state.watch, ...acts },
    open,
    close() {
      isOpen = false
      saying.close()
    },
    async playQuestion() {
      const telling = held.now()
      if (telling.show !== 'question') return
      const { id: turnId, hasAudio, readAloud } = telling.question
      if (!hasAudio) {
        if (readAloud) await playReadAloud()
        return
      }
      await player.play('question', voiceOf(call, turnId))
    },
    playReadAloud,
    showTheirWords() {
      const now = held.now()
      if (now.show === 'question' && now.late) change({ question: now.late, late: null })
    },
    write(words) {
      if (held.now().show !== 'question' || isSending()) return
      acts.write(words)
      kept.keepWords(words)
    },
    async recordAgain() {
      if (held.now().show !== 'question' || isSending()) return
      acts.recordAgain()
      await kept.forgetRecording()
    },
    allowAi(allowed) {
      if (saying.now().mayAskAi) acts.allowAi(allowed)
    },
    send,
    agree: () => asChosen.after(() => call('agree', {})),
    signedIn: asChosen.signedIn,
  }
}
