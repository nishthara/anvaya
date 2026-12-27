import { useState } from 'react'
import type { PageState } from '../../../web/src/flows'

/** `first` belongs above everything else, and `later` at the end of the page, where it pushes nothing down. */
export type Came = 'first' | 'later'

interface Known<Id> {
  /** Those that were there when the page first showed. */
  atFirst: Id[]
  /** Where the last answer was given. What became of it is said only there. */
  answeredIn: Came | null
}
export interface AtFirst<Id> extends Known<Id> {
  /** Until then the page can't know what stands above everything else. Not any more when nobody could say. */
  isLoading: boolean
  /** One has come since. */
  hasLate: boolean
  answers: (where: Came) => void
}

/** Nobody could say. So whatever comes is late, also what was there before the connection broke. */
const NOTHING = { atFirst: [], answeredIn: null }

/** Null while the page isn't there: it is loading, or whoever is signed out sees another one. It begins anew after that. */
function knownNow<T, Id>(state: PageState<T>, before: Known<Id> | null, idsOf: (data: T) => Id[]): Known<Id> | null {
  if (state.show === 'loading' || state.show === 'signed_out') return null
  if (state.show !== 'ready') return NOTHING
  return before ?? { atFirst: idsOf(state.data), answeredIn: null }
}

/** For questions that may come while a page is open: nothing may move under a finger then. */
export function useAtFirst<T, Id>(state: PageState<T>, idsOf: (data: T) => Id[]): AtFirst<Id> {
  const [before, setKnown] = useState<Known<Id> | null>(null)
  const known = knownNow(state, before, idsOf)
  if (known !== before) setKnown(known)
  const { atFirst, answeredIn } = known ?? NOTHING
  return {
    ...{ atFirst, answeredIn, isLoading: state.show === 'loading' },
    hasLate: state.show === 'ready' && idsOf(state.data).some((id) => !atFirst.includes(id)),
    answers(where) {
      setKnown({ atFirst, answeredIn: where })
    },
  }
}

export const cameThen = <Id>(atFirst: Id[], id: Id): Came => (atFirst.includes(id) ? 'first' : 'later')
