import type { Member, ThreadId } from '@anvaya/shared'
import type { Call } from '../api/client'
import type { Part } from './gathering'
import { hold } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble } from './page'

export type PrivateLinkState = { is: 'nothing' | 'working' | 'stopped' } | { is: 'refused'; why: PageTrouble }

export interface PrivateLinkFlow extends Flow<PrivateLinkState> {
  /** Whoever has the link can't open it any more. The question stays. Nothing says whether there still was one. */
  stop: () => Promise<void>
}

/** Whether whoever is looking gave somebody without an account a link to answer. Only for comfort: the backend decides. */
export const hasPrivateLink = ({ mayHandOver, thread }: Pick<Part, 'mayHandOver' | 'thread'>, members: Member[]) =>
  mayHandOver && members.some(({ id, joined }) => id === thread.teller.personId && !joined)

export function createPrivateLink(call: Call, threadId: ThreadId): PrivateLinkFlow {
  const state = hold<PrivateLinkState>({ is: 'nothing' })
  return {
    now: state.now,
    watch: state.watch,
    async stop() {
      const { is } = state.now()
      if (is === 'working' || is === 'stopped') return
      state.set({ is: 'working' })
      const done = await call('cancelLink', { threadId })
      state.set(done.ok ? { is: 'stopped' } : { is: 'refused', why: troubleWith(done.error) })
    },
  }
}
