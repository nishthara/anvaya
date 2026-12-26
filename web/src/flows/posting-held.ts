import type { Call } from '../api/client'
import { hold } from './held'
import { oneIfNeeded } from './posting-state'
import type { PostingState, Writing } from './posting-state'
import { createWhom } from './whom'

type Change = (make: (before: Writing) => Partial<Writing>) => void

/** What the page for sharing shows, and the ways in which it changes. */
export function holdPosting(call: Call) {
  const state = hold<PostingState>({ show: 'loading' })
  const whom = createWhom(call)
  const writing = () => {
    const now = state.now()
    return now.show === 'writing' ? now : null
  }
  const change: Change = (make) => {
    const before = writing()
    if (before) state.set(whom.seen({ ...before, ...make(before) }))
  }
  const isSending = () => writing()?.sending === true
  /** What goes. Nothing of it changes while it goes, so it's always what they pressed "send" for. */
  const changeIt: Change = (make) => {
    if (!isSending()) change(make)
  }
  /** Those who haven't joined can't be chosen, so it says what works instead. */
  const lookInstead = () => {
    const now = writing()
    if (!now) return
    void whom.lookInstead(now, () => {
      change(() => ({}))
    })
  }
  /** Whom it goes to, and when. */
  const pickAnew: Change = (make) => {
    if (isSending()) return
    change((before) => oneIfNeeded({ ...before, ...make(before), trouble: null, cityNeeded: [], notAllowed: [] }))
    lookInstead()
  }
  return { state, whom, writing, change, changeIt, isSending, lookInstead, pickAnew }
}
