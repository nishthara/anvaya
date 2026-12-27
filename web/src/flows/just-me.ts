import type { AddedThing, Entry, Letter, PersonId } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold } from './held'
import type { Flow } from './held'
import { whoHas } from './timeline'

export type JustMeTrouble = 'offline' | 'signed_out' | 'not_found' | 'failed'
export interface AddingState {
  isIn: boolean
  /** `added` and `taken_out`: just now, by them. */
  is: 'nothing' | 'working' | 'added' | 'taken_out'
  /** Nothing changed then. */
  trouble: JustMeTrouble | null
}
export interface AddingFlow extends Flow<AddingState> {
  open: () => Promise<void>
  close: () => void
  /** Adds it to their Just me, or takes it out. Nobody else is ever told. */
  put: (isIn: boolean) => Promise<void>
  /** What the page says after it was loaded anew, perhaps because they did it on another phone. */
  seen: (isIn: boolean) => void
}

const TROUBLE: Partial<Record<string, JustMeTrouble>> = {
  offline: 'offline',
  sign_in_required: 'signed_out',
  not_found: 'not_found',
}

/** One post, letter, memory or story, and whether it is in their Just me. */
export function createAdding(call: Call, what: AddedThing, wasIn: boolean): AddingFlow {
  const state = hold<AddingState>({ isIn: wasIn, is: 'nothing', trouble: null })
  let last = wasIn
  return {
    now: state.now,
    watch: state.watch,
    open: () => Promise.resolve(),
    close: () => undefined,
    async put(isIn) {
      const before = state.now()
      if (before.is === 'working') return
      state.set({ ...before, is: 'working', trouble: null })
      const done = await (isIn ? call('addToJustMe', { what }) : call('takeOutOfJustMe', what))
      if (done.ok) state.set({ isIn, is: isIn ? 'added' : 'taken_out', trouble: null })
      else state.set({ ...before, trouble: TROUBLE[done.error] ?? 'failed' })
    },
    seen(isIn) {
      if (isIn === last) return
      last = isIn
      const now = state.now()
      if (now.is !== 'working' && now.isIn !== isIn) state.set({ isIn, is: 'nothing', trouble: null })
    },
  }
}

/**
 * Whether it goes from their Just me when it is taken back, or when they leave that circle. Say so before they add it. Their
 * own stays theirs, and a letter to one person stays with both. A story always goes, also their own.
 */
export const mayGo = (
  kind: AddedThing['kind'],
  { by, to }: { by: PersonId; to?: Letter['to'] },
  me: PersonId,
): boolean => kind === 'turn' || (by !== me && (to ?? null) === null)

/**
 * Where a card in their Just me comes from. `only_me` and `not_yet` are as on a timeline. `from`: somebody else shared it
 * in these circles. `also_in`: it is their own, and is there as well. `in_none`: it was in a circle they aren't in now.
 * `between_two`: a letter to one person, also once one of the two has left the circle it was sent in.
 */
export function comesFrom(
  entry: Entry,
  me: string,
): 'only_me' | 'not_yet' | 'from' | 'also_in' | 'in_none' | 'between_two' {
  const isMine = entry.from.personId === me
  const who = whoHas(entry)
  if (isMine && who !== 'shared') return who
  if (entry.letter && entry.letter.to !== null) return 'between_two'
  if (entry.circles.length === 0) return 'in_none'
  return isMine ? 'also_in' : 'from'
}
