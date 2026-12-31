import type { Check, Member, Named, PersonId, Thread, ThreadId, Turn, TurnId } from '@anvaya/shared'
import type { Result } from '../api/client'
import { createAsChosen } from './as-chosen'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble, Refused } from './page'
import { createSaying, isReadyToAdd, whatIsSaid } from './saying'
import type { Saying, SayingActs, SayingNeeds } from './saying'
import { together } from './together'

/** Why it hasn't gone. What they recorded or typed is still there. */
export type SayToTrouble =
  | 'offline'
  /** Let them sign in on top of this page, then `signedIn`. */
  | 'signed_out'
  /** They haven't agreed yet that what they share is checked first. Say it, then `agree`. */
  | 'check_needed'
  /** What they told before in this conversation is still being checked. */
  | 'being_checked'
  | 'said_not_them'
  | 'you_blocked_them'
  /** The story isn't there for them any more. */
  | 'not_open'
  | 'too_many_files'
  | 'storage_full'
  | 'too_long'
  | 'failed'

const TROUBLE: Partial<Record<Refused, SayToTrouble>> = {
  offline: 'offline',
  sign_in_required: 'signed_out',
  check_needed: 'check_needed',
  still_working: 'being_checked',
  said_not_them: 'said_not_them',
  you_blocked_them: 'you_blocked_them',
  not_found: 'not_open',
  no_story_yet: 'not_open',
  taken_out: 'not_open',
  too_many_files: 'too_many_files',
  storage_full: 'storage_full',
  too_long_to_share: 'too_long',
}

interface About {
  threadId: ThreadId
  circleId: Thread['circleId']
  /** The only one who hears it. */
  to: Named
  members: Member[]
  /** False: they hear it once they have joined. Say so before and after. */
  hasJoined: boolean
  /** Then offer to invite them. Only whoever runs the circle can. */
  mayInvite: boolean
}
interface Sending {
  sending: boolean
  trouble: SayToTrouble | null
}

export type SayToState =
  | { show: 'loading' }
  /** `not_found` also when there is nobody here to say something to. */
  | { show: PageTrouble }
  | (Saying & About & Sending & { show: 'writing' })
  /** `check` is why they can't hear it yet. Null when they can. */
  | (About & { show: 'sent'; check: Check | null })

export interface SayToFlow extends Flow<SayToState>, SayingActs {
  open: () => Promise<void>
  close: () => void
  send: () => Promise<void>
  agree: () => Promise<void>
  /** At `signed_out`, once they are in again. It goes only when nothing was changed since. */
  signedIn: () => Promise<void>
}

/**
 * Whom somebody can say something to about a story: whoever asked, to whoever told it, and the other way round. Nobody
 * else can tell that there is anything. Null when there is nobody, also while the story is out of the circle, and only
 * for comfort: the backend decides.
 */
export function whomToTell({ askedBy, teller, turns }: Pick<Thread, 'askedBy' | 'teller' | 'turns'>, me: PersonId) {
  const story = turns.find(({ kind }) => kind === 'story')
  if (!story || story.takenDown || askedBy.personId === teller.personId) return null
  if (teller.personId === me) return askedBy
  return askedBy.personId === me && story.speakerConfirmed ? teller : null
}

type Held = Exclude<SayToState, { show: 'writing' }> | (About & Sending & { show: 'writing' })

/** Something for one person about a story. Never mistake it for a side, which everybody in the circle hears. */
export function createSayTo(needs: SayingNeeds): SayToFlow {
  const { call, threadId } = needs
  const held = hold<Held>({ show: 'loading' })
  const isSending = () => {
    const now = held.now()
    return now.show === 'writing' && now.sending
  }
  const saying = createSaying(needs, () => held.now().show !== 'writing' || isSending())
  const state = madeOf([held, saying], (): SayToState => {
    const now = held.now()
    return now.show === 'writing' ? { ...saying.now(), ...now } : now
  })
  let loading: Promise<void> | null = null
  /** What was there before they sent anything. */
  let before = new Set<TurnId>()
  let me: PersonId | null = null

  const change = (more: Partial<Sending>) => {
    const now = held.now()
    if (now.show === 'writing') held.set({ ...now, ...more })
  }

  async function load(): Promise<void> {
    held.set({ show: 'loading' })
    const all = await together(call('seeProfile', {}), call('seeThread', { threadId }), saying.load())
    if (!all.ok) {
      held.set({ show: troubleWith(all.error) })
      return
    }
    const [profile, thread] = all.data
    me = profile.id
    before = new Set(thread.turns.map(({ id }) => id))
    const to = whomToTell(thread, me)
    if (!to) {
      held.set({ show: 'not_found' })
      return
    }
    const { circleId } = thread
    const circle = await call('seeCircle', { circleId })
    const members = circle.ok ? circle.data.members : []
    const hasJoined = members.find(({ id }) => id === to.personId)?.joined !== false
    const runsIt = members.some(({ id, role }) => id === me && role === 'core')
    held.set({
      ...{ show: 'writing', threadId, circleId, to, members, hasJoined, mayInvite: !hasJoined && runsIt },
      ...{ sending: false, trouble: null },
    })
  }

  /** What is typed has no number of its own, so after a lost answer we look first whether it is there. */
  async function whatArrived(words: string): Promise<Result<Turn | null>> {
    const seen = await call('seeThread', { threadId })
    if (!seen.ok) return seen
    const mine = seen.data.turns.find(
      ({ id, kind, author, text }) =>
        kind === 'reply' && !before.has(id) && author.personId === me && text === words.trim(),
    )
    return { ok: true, data: mine ?? null }
  }

  function showSent(check: Check | null): void {
    const now = held.now()
    if (now.show !== 'writing') return
    const { circleId, to, members, hasJoined, mayInvite } = now
    held.set({ show: 'sent', threadId, circleId, to, members, hasJoined, mayInvite, check })
  }

  const deliver = () => saying.deliver((what) => call('reply', { threadId, said: what, onlyAsReply: true }))
  /** As long as nobody could look, sending it again might say it twice. */
  async function sendOnce(words: string): Promise<Result<Turn>> {
    const arrived = await whatArrived(words)
    if (!arrived.ok) return arrived
    return arrived.data ? { ok: true, data: arrived.data } : deliver()
  }

  let wasLost = false
  async function send(): Promise<void> {
    const now = state.now()
    if (now.show !== 'writing' || now.sending || !isReadyToAdd(now)) return
    asChosen.press()
    saying.acts.quiet()
    change({ sending: true, trouble: null })
    const said = await (wasLost && now.recorder.is !== 'recorded' ? sendOnce(now.words) : deliver())
    if (said.ok) {
      showSent(said.data.check ?? null)
      return
    }
    wasLost ||= said.error === 'offline'
    change({ sending: false, trouble: TROUBLE[said.error] ?? 'failed' })
  }

  const asChosen = createAsChosen({
    ...{ isSending, send, change, troubleOf: (error: Refused) => TROUBLE[error] ?? 'failed' },
    chosen: () => whatIsSaid(saying.now()),
  })

  return {
    ...{ now: state.now, watch: state.watch, close: saying.close, ...saying.acts },
    async open() {
      const { show } = held.now()
      if (show !== 'writing' && show !== 'sent') await (loading ??= load().finally(() => (loading = null)))
    },
    send,
    agree: () => asChosen.after(() => call('agree', {})),
    signedIn: asChosen.signedIn,
  }
}
