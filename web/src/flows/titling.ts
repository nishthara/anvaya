import type { ThreadId } from '@anvaya/shared'
import { Title } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble, Refused } from './page'

/** `look_again`: it has another title since. It is shown now, so they can say once more what they want. */
export type TitleTrouble = 'title' | 'look_again' | PageTrouble
export interface Titled {
  threadId: ThreadId
  is: 'working' | 'saved' | TitleTrouble
}
export interface Titling extends Flow<Titled | null> {
  /** For the two who talk, so only where a thread has `changedAt`. An empty one takes the title away. Null when it did nothing. */
  entitle: (
    thread: { id: ThreadId; changedAt?: string | undefined },
    typed: string,
  ) => Promise<'saved' | TitleTrouble | null>
}

const whyNot = (error: Refused): TitleTrouble => (error === 'look_again' ? error : troubleWith(error))

/** `again` shows the conversation with it. */
export function createTitling(call: Call, again: () => Promise<void>): Titling {
  const state = hold<Titled | null>(null)
  return {
    now: state.now,
    watch: state.watch,
    async entitle({ id: threadId, changedAt }, typed) {
      if (state.now()?.is === 'working' || changedAt === undefined) return null
      const title = Title.nullable().safeParse(typed.trim() === '' ? null : typed)
      if (!title.success) {
        state.set({ threadId, is: 'title' })
        return 'title'
      }
      state.set({ threadId, is: 'working' })
      const done = await call('renameThread', { threadId, title: title.data, changedAt })
      const why = done.ok ? 'saved' : whyNot(done.error)
      if (['saved', 'look_again', 'not_found'].includes(why)) await again()
      state.set({ threadId, is: why })
      return why
    },
  }
}
