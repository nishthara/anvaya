import type { CircleId, Language, PersonId } from '@anvaya/shared'
import { NewName } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble } from './page'

/** Whom it is about, and how it went. `name`: that can't be one. At `not_found` they went, or have joined meanwhile. */
export interface Named {
  personId: PersonId
  what: 'call' | 'about'
  is: 'working' | 'saved' | 'name' | PageTrouble
}
export interface Naming extends Flow<Named | null> {
  /**
   * What they call somebody, as it is in the field. Empty for nothing. The others in the circle
   * don't see it, but whoever opens a private link from them is greeted with it. Say both beside it.
   */
  callThem: (personId: PersonId, typed: string) => Promise<boolean>
  /** For whoever runs the circle, about somebody who hasn't joined. Give it only what was changed: a new name may still be checked. */
  correct: (personId: PersonId, about: { name?: string; language?: Language }) => Promise<boolean>
}

/** `again` shows the circle with it. */
export function createNaming(call: Call, circleId: CircleId, again: () => Promise<void>): Naming {
  const state = hold<Named | null>(null)

  async function does(which: Omit<Named, 'is'>, what: () => Promise<Result<unknown>>): Promise<boolean> {
    state.set({ ...which, is: 'working' })
    const done = await what()
    const is = done.ok ? 'saved' : troubleWith(done.error)
    if (is === 'saved' || is === 'not_found') await again()
    state.set({ ...which, is })
    return done.ok
  }
  const isBusy = () => state.now()?.is === 'working'

  return {
    now: state.now,
    watch: state.watch,
    async callThem(personId, typed) {
      if (isBusy()) return false
      const which = { personId, what: 'call' } as const
      const name = typed.trim() === '' ? null : NewName.safeParse(typed)
      if (name?.success === false) {
        state.set({ ...which, is: 'name' })
        return false
      }
      return does(which, () => call('changeRelationship', { circleId, personId, callName: name?.data ?? null }))
    },
    async correct(personId, { name: typed, language }) {
      if (isBusy()) return false
      const which = { personId, what: 'about' } as const
      const name = NewName.optional().safeParse(typed)
      if (!name.success) {
        state.set({ ...which, is: 'name' })
        return false
      }
      if (typed === undefined && language === undefined) {
        state.set({ ...which, is: 'saved' })
        return true
      }
      return does(which, () => call('changeMember', { circleId, personId, name: name.data, language }))
    },
  }
}
