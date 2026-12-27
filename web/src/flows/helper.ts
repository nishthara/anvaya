import type { HelperConversationId, HelperReply, HelperTurn, PersonId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { createListening } from '../helper/listening'
import type { Recording } from '../recording/microphone'
import type { PutFile } from '../recording/outbox'
import type { Ear } from '../recording/ear'
import { hold } from './held'
import type { Flow } from './held'
import { helperTroubleOf, offerIn, stillThere } from './helper-state'
import type { HelperOffer, HelperState, HelperTrouble, Talking } from './helper-state'
import type { Kept } from './looking'
import { troubleWith } from './page'
import type { Refused } from './page'
import { createPlayer } from './player'
import type { Sound } from './player'
import { createUploads } from './upload'

export interface HelperNeeds {
  call: Call
  put: PutFile
  ear: () => Ear
  sound: () => Sound
}

export interface HelperFlow extends Flow<HelperState> {
  open: () => Promise<void>
  close: () => void
  allowAi: (allowed: boolean) => Promise<void>
  /** The one big button. The first press says hello and then listens. A press while it speaks listens at once. */
  press: () => Promise<void>
  /** One of two people who could be meant. */
  choose: (personId: PersonId) => Promise<void>
  /** Closes the microphone and stops speaking, such as when they put the phone away. */
  quiet: () => void
  kept: Pick<Kept, 'look' | 'cover'>
}

const SHORTEST_MS = 1000
const FIRST: Talking = { show: 'here', is: 'ready', says: null, offer: { is: 'nothing' }, trouble: null }
/** Nothing to hear. A phone that has played something right after a tap goes on playing without one. */
const SILENCE = () =>
  new Blob([bytesOf('UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAAA='), new Uint8Array(80).fill(128)], {
    type: 'audio/wav',
  })

/**
 * Talking to Anvaya. It listens only after a press, says on the screen whatever it says aloud, and shows whom or what it
 * understood. It never records a message and never sends one: it offers the page where they do that themselves.
 */
export function createTalk({ call, put, ear, sound }: HelperNeeds): HelperFlow {
  const state = hold<HelperState>({ show: 'loading' })
  const player = createPlayer(sound)
  const uploads = createUploads(call, put)
  const { record, loudness } = ear()
  let conversation: { id: HelperConversationId; endsAt: number } | null = null
  let since = 0
  let lastedMs = 0
  /** The phone was put away. An answer that comes now is shown, and not spoken. */
  let isPutAway = false
  /** Whatever was under way before no longer counts. */
  let latest = 0
  /** The hello names nobody and nothing that could be taken away. */
  let isHello = true

  const change = (more: Partial<Talking>) => {
    const now = state.now()
    if (now.show === 'here') state.set({ ...now, ...more })
  }
  const listening = createListening({
    record,
    loudness,
    changed(isListening) {
      if (isListening) since = Date.now()
      else lastedMs = Date.now() - since
      change({ is: isListening ? 'listening' : 'ready' })
    },
    heard: (clip) => void heard(clip),
  })

  async function open(): Promise<void> {
    const mine = (latest += 1)
    state.set({ show: 'loading' })
    const seen = await call('seeHelper', {})
    if (mine !== latest) return
    if (!seen.ok) state.set({ show: troubleWith(seen.error) })
    else if (seen.data.isThere) state.set(FIRST)
    else if (seen.data.needsYes) state.set({ show: 'may_we', answer: null, isWorking: false, trouble: null })
    else state.set({ show: 'off' })
  }

  function quiet(): void {
    isPutAway = true
    listening.close()
    player.stop()
    const now = state.now()
    if (now.show === 'here' && now.is !== 'thinking') change({ is: 'ready' })
  }

  function end(): void {
    if (conversation) void call('endHelper', { conversationId: conversation.id })
    conversation = null
  }

  function stopWith(error: Refused): void {
    if (error === 'sign_in_required') state.set({ show: 'signed_out' })
    else if (error === 'ai_not_allowed') void open()
    else {
      const trouble = helperTroubleOf(error)
      if (trouble === 'over') conversation = null
      stumbles(trouble)
    }
  }
  const stumbles = (trouble: HelperTrouble) => {
    change({ is: 'ready', trouble, says: null, offer: { is: 'nothing' } })
  }

  /** On the screen first, then aloud. Gives back whether it was heard to its end. */
  async function speaks(reply: HelperReply, is: 'greeting' | 'answering'): Promise<boolean> {
    const mine = latest
    const offer = is === 'greeting' ? ({ is: 'nothing' } as const) : await offerIn(call, reply)
    if (mine !== latest) return false
    if (reply.wants === 'nothing') conversation = null
    const speech = isPutAway ? null : reply.speech
    isHello = is === 'greeting'
    change({ is: speech === null ? 'ready' : is, says: reply.says, offer, trouble: null })
    if (speech === null) return false
    const played = await player.play('says', soundOf(speech))
    // After a press it is listening already.
    if (mine !== latest || played === 'stopped') return false
    change({ is: 'ready' })
    return played === 'ended'
  }

  async function begin(): Promise<void> {
    const mine = (latest += 1)
    change({ is: 'thinking', says: null, offer: { is: 'nothing' }, trouble: null })
    void player.play('silence', SILENCE())
    const started = await call('startHelper', {})
    if (mine !== latest) {
      if (started.ok) void call('endHelper', { conversationId: started.data.conversationId })
      return
    }
    if (!started.ok) {
      stopWith(started.error)
      return
    }
    conversation = { id: started.data.conversationId, endsAt: Date.parse(started.data.endsAt) }
    if (await speaks(started.data, 'greeting')) await listens()
  }

  async function listens(): Promise<void> {
    latest += 1
    player.stop()
    change({ is: 'opening', trouble: null })
    const mine = latest
    try {
      await listening.press()
    } catch {
      if (mine === latest) change({ is: 'ready', trouble: 'no_microphone' })
    }
  }

  async function heard(clip: Recording): Promise<void> {
    if (lastedMs < SHORTEST_MS) change({ trouble: 'too_short' })
    else await tells((id) => uploads.use(clip, (audioId) => told(id, { kind: 'said', audioId, pendingId: null })))
  }

  const told = (conversationId: HelperConversationId, turn: HelperTurn) => call('tellHelper', { conversationId, turn })

  async function tells(ask: (id: HelperConversationId) => Promise<Result<HelperReply>>): Promise<void> {
    if (!conversation) return
    const mine = (latest += 1)
    player.stop()
    change({ is: 'thinking', trouble: null, offer: { is: 'nothing' } })
    const reply = await ask(conversation.id)
    if (mine !== latest) return
    if (reply.ok) await speaks(reply.data, 'answering')
    else stopWith(reply.error)
  }

  return {
    now: state.now,
    watch: state.watch,
    open,
    close() {
      latest += 1
      quiet()
      end()
    },
    async allowAi(allowed) {
      const now = state.now()
      if (now.show !== 'may_we' || now.isWorking) return
      state.set({ ...now, isWorking: true, trouble: null })
      const kept = await call('setConsent', { kind: 'ai_processing', granted: allowed })
      if (kept.ok && allowed) await open()
      else {
        const trouble = kept.ok ? null : troubleWith(kept.error)
        state.set({ show: 'may_we', answer: kept.ok ? allowed : null, isWorking: false, trouble })
      }
    },
    async press() {
      const now = state.now()
      if (now.show !== 'here' || now.is === 'thinking' || now.is === 'opening') return
      isPutAway = false
      if (now.is === 'listening') await listening.press()
      else if (conversation && conversation.endsAt > Date.now()) await listens()
      else await begin()
    },
    async choose(personId) {
      const now = state.now()
      if (now.show !== 'here' || now.is === 'thinking') return
      listening.close()
      isPutAway = false
      await tells((id) => told(id, { kind: 'choice', personId }))
    },
    quiet,
    kept: {
      look(isLess) {
        if (isLess) void looksAgain()
      },
      cover: forget,
    },
  }

  /** Whom or what it shows may be what was taken away, or it was something else. */
  async function looksAgain(): Promise<void> {
    const now = state.now()
    if (now.show !== 'here') return
    const { offer } = now
    if (offer.is === 'nothing' || offer.is === 'ways') {
      forget()
      return
    }
    const left = await stillThere(call, offer)
    const then = state.now()
    if (left !== offer && then.show === 'here' && then.offer === offer) takesAway(left)
  }

  function forget(): void {
    const now = state.now()
    if (now.show !== 'here' || isHello) return
    takesAway(now.offer.is === 'nothing' ? now.offer : { is: 'ways' })
  }

  /** What it said goes too, for it may name them. An open microphone stays open, and the page goes on saying so. */
  function takesAway(offer: HelperOffer): void {
    const now = state.now()
    if (now.show !== 'here') return
    player.stop()
    change({ is: now.is === 'answering' ? 'ready' : now.is, says: null, offer })
  }
}

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (one) => one.charCodeAt(0))
}
const soundOf = (speech: string) => new Blob([bytesOf(speech)], { type: 'audio/mpeg' })
