import type { ThreadId } from '@anvaya/shared'
import { Title } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble } from './page'

/** `look_again`: it has another title since. It is shown now, so they can say once more what they want. */
export type TitleTrouble = 'title' | 'look_again' | PageTrouble
export interface Titled {
  threadId: ThreadId
  is: 'working' | 'saved' | TitleTrouble
}
export interface Titling extends Flow<Titled | null> {
  /** For the two who talk, so only where a thread has `changedAt`. An empty one takes the title away. */
  entitle: (thread: { id: ThreadId; changedAt?: string | undefined }, typed: string) => Promise<boolean>
}

/** `again` shows the conversation with it. */
export function createTitling(call: Call, again: () => Promise<void>): Titling {
  const state = hold<Titled | null>(null)
  return {
    now: state.now,
    watch: state.watch,
    async entitle({ id: threadId, changedAt }, typed) {
      if (state.now()?.is === 'working' || changedAt === undefined) return false
      const title = typed.trim() === '' ? null : Title.safeParse(typed)
      if (title?.success === false) {
        state.set({ threadId, is: 'title' })
        return false
      }
      state.set({ threadId, is: 'working' })
      const done = await call('renameThread', { threadId, title: title?.data ?? null, changedAt })
      const why = done.ok ? 'saved' : done.error === 'look_again' ? 'look_again' : troubleWith(done.error)
      if (['saved', 'look_again', 'not_found'].includes(why)) await again()
      state.set({ threadId, is: why })
      return done.ok
    },
  }
}
