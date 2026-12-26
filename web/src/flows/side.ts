import type { Check, Member, Thread, ThreadId, Turn } from '@anvaya/shared'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble, Refused } from './page'
import { createSaying, isReadyToAdd } from './saying'
import type { Saying, SayingActs, SayingNeeds } from './saying'

/** Why a side hasn't gone. What they recorded or typed is still there. */
export type SideTrouble =
  | 'offline'
  /** Let them sign in on top of this page, then `send` again. */
  | 'signed_out'
  /** They haven't agreed yet that what they share is checked first. Say it, then `agree`. */
  | 'check_needed'
  /** The circle can't hear a story there, or not any more. */
  | 'no_story_yet'
  /** They have added as many here as one may. Deleting one makes room. */
  | 'sides_full'
  | 'too_many_files'
  | 'storage_full'
  | 'too_long'
  | 'failed'

const TROUBLE: Partial<Record<Refused, SideTrouble>> = {
  offline: 'offline',
  sign_in_required: 'signed_out',
  check_needed: 'check_needed',
  no_story_yet: 'no_story_yet',
  not_found: 'no_story_yet',
  sides_full: 'sides_full',
  too_many_files: 'too_many_files',
  storage_full: 'storage_full',
  too_long_to_share: 'too_long',
}
const troubleOf = (error: Refused): SideTrouble => TROUBLE[error] ?? 'failed'

interface Adding {
  /** The one that a side is added to. */
  thread: Thread
  members: Member[]
  /** AI thinks so. Offer both, `sendHere` and `sendAsItsOwn`, and never stand in the way. */
  soundsLikeItsOwn: boolean
  sending: boolean
  trouble: SideTrouble | null
}

export type SideState =
  | { show: 'loading' }
  | { show: PageTrouble }
  | (Saying & Adding & { show: 'writing' })
  /** `check` is why nobody else can hear it yet. Null when they can. */
  | { show: 'sent'; threadId: ThreadId; check: Check | null; isItsOwn: boolean }

export interface SideFlow extends Flow<SideState>, SayingActs {
  open: () => Promise<void>
  close: () => void
  /** Something typed may get the hint first. Then it hasn't gone yet. */
  send: () => Promise<void>
  sendHere: () => Promise<void>
  sendAsItsOwn: () => Promise<void>
  agree: () => Promise<void>
}

type Writing = Extract<SideState, { show: 'writing' }>
type Wish = 'ask_first' | 'here' | 'its_own'
type Held = Exclude<SideState, Writing> | (Adding & { show: 'writing' })

export function createSide(needs: SayingNeeds): SideFlow {
  const { call, threadId } = needs
  const held = hold<Held>({ show: 'loading' })
  const saying = createSaying(needs)
  const state = madeOf([held, saying], (): SideState => {
    const now = held.now()
    return now.show === 'writing' ? { ...saying.now(), ...now } : now
  })
  let wish: Wish = 'ask_first'

  const change = (more: Partial<Adding>) => {
    const before = held.now()
    if (before.show === 'writing') held.set({ ...before, ...more })
  }

  let loading: Promise<void> | null = null

  async function load(): Promise<void> {
    held.set({ show: 'loading' })
    const [thread, ready] = await Promise.all([call('seeThread', { threadId }), saying.load()])
    if (!thread.ok || !ready.ok) {
      held.set({ show: troubleWith(!thread.ok ? thread.error : !ready.ok ? ready.error : 'internal') })
      return
    }
    const circle = await call('seeCircle', { circleId: thread.data.circleId })
    held.set({
      ...{ show: 'writing', thread: thread.data, members: circle.ok ? circle.data.members : [] },
      ...{ soundsLikeItsOwn: false, sending: false, trouble: null },
    })
  }

  async function send(how: Wish): Promise<void> {
    const now = state.now()
    if (now.show !== 'writing' || now.sending || !isReadyToAdd(now)) return
    wish = how
    saying.acts.quiet()
    change({ sending: true, trouble: null })
    if (how === 'ask_first' && (await soundsLikeItsOwn(now))) {
      change({ sending: false, soundsLikeItsOwn: true })
      return
    }
    const added = await saying.deliver((said) => call('addSide', { threadId, said }))
    if (added.ok) await showSent(added.data)
    else change({ sending: false, trouble: troubleOf(added.error) })
  }

  /** Only for what was typed. No answer is no hint. */
  async function soundsLikeItsOwn({ recorder: heard, words }: Writing): Promise<boolean> {
    if (heard.is === 'recorded') return false
    const hint = await call('seeSideHint', { threadId, text: words.trim() })
    return hint.ok && hint.data.soundsLikeItsOwn
  }

  async function showSent({ threadId: mine, check }: Turn): Promise<void> {
    const left = wish === 'its_own' ? await call('leaveGathering', { threadId: mine }) : null
    held.set({ show: 'sent', threadId: mine, check: check ?? null, isItsOwn: left?.ok ?? false })
  }

  return {
    ...{ now: state.now, watch: state.watch, close: saying.close, ...saying.acts },
    async open() {
      const { show } = held.now()
      if (show !== 'writing' && show !== 'sent') await (loading ??= load().finally(() => (loading = null)))
    },
    write(words) {
      saying.acts.write(words)
      change({ soundsLikeItsOwn: false })
    },
    send: () => send('ask_first'),
    sendHere: () => send('here'),
    sendAsItsOwn: () => send('its_own'),
    async agree() {
      const agreed = await call('agree', {})
      if (agreed.ok) await send(wish)
      else change({ trouble: troubleOf(agreed.error) })
    },
  }
}
