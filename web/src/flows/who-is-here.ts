import type { EndpointName } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold } from './held'
import type { Flow } from './held'
import type { Overheard } from './overheard'

/**
 * Counts how often somebody else came to be here. Not when they are back. Whoever comes in where nobody knew who was
 * here before counts as somebody else, because what is there may not be theirs.
 */
export interface WhoIsHere extends Flow<number> {
  /** The same requests. */
  listenIn: (call: Call) => Call
  /** Whether one of them may still say that somebody else is here. Wait for it before anything is sent. */
  settled: () => Promise<unknown> | null
  /** A page begins, and not each asks who is here. Before the first answer nobody would know whose it was. */
  meet: () => void
  /** Somebody else may have signed in beside this page. */
  look: () => void
  /** Whose the page is now. Null before anybody has said it. */
  who: () => string | null
  /** The same as `look`, for whoever can't go on without the answer. */
  ask: () => Promise<Result<unknown>>
  /** They signed out in another tab, so every page of theirs begins anew. */
  leaves: () => void
}

/** After these, somebody else may be here. */
const COMING_IN = new Set<EndpointName>([
  ...(['signIn', 'finishPasskeySignIn', 'signUp', 'finishPasskeyAccount'] as const),
  ...(['join', 'finishPasskeyJoin', 'finishRecovery'] as const),
])

export function createWhoIsHere(overheard: Pick<Overheard, 'watch' | 'moment'>): WhoIsHere {
  const turn = hold(0)
  let who: string | null = null
  /** What was asked for before this may still name whoever was here. */
  let since = 0
  let pending: Promise<unknown> | null = null
  let isComingIn = false
  let wasAsked = false
  let ask: Call | null = null

  overheard.watch((whose, asked) => {
    if (whose.who !== 'person' || whose.id === who || asked < since) return
    const isElse = who !== null || isComingIn
    who = whose.id
    since = overheard.moment()
    if (isElse) turn.set(turn.now() + 1)
  })

  function waitFor<T>(answer: Promise<T>): Promise<T> {
    const mine = answer.finally(() => {
      if (pending === mine) pending = null
    })
    pending = mine
    return mine
  }

  function look(): void {
    if (ask && !pending) void waitFor(ask('seeProfile', {}))
  }
  async function askNow(): Promise<Result<unknown>> {
    // What was asked before may be from before somebody else came in.
    while (pending) await pending
    return ask ? waitFor(ask('seeProfile', {})) : { ok: false, error: 'offline' }
  }
  function comesIn<T>(answer: Promise<T>): Promise<T> {
    isComingIn = true
    return waitFor(
      answer.finally(() => {
        isComingIn = false
      }),
    )
  }

  return {
    now: turn.now,
    watch: turn.watch,
    listenIn(call) {
      ask = call
      return (name, input, as) => (COMING_IN.has(name) ? comesIn(call(name, input, as)) : call(name, input, as))
    },
    settled: () => pending,
    meet() {
      if (who === null && !wasAsked) look()
      wasAsked = true
    },
    look() {
      if (who !== null || wasAsked) look()
    },
    who: () => who,
    ask: askNow,
    leaves() {
      who = null
      since = overheard.moment()
      turn.set(turn.now() + 1)
    },
  }
}
