import { useState } from 'react'
import type { PageState } from '../../../web/src/flows'

/** `first` belongs above everything else, and `later` at the end of the page, where it pushes nothing down. */
export type Came = 'first' | 'later'

export interface AtFirst<Id> {
  /** Until then the page can't know what stands above everything else. Not any more when nobody could say. */
  isLoading: boolean
  /** Those that were there when the page first showed. */
  atFirst: Id[]
  /** One has come since. */
  hasLate: boolean
}

/** For questions that may come while a page is open: nothing may move under a finger then. */
export function useAtFirst<T, Id>(state: PageState<T>, idsOf: (data: T) => Id[]): AtFirst<Id> {
  const [atFirst, setAtFirst] = useState<Id[] | null>(null)
  const isLoading = state.show === 'loading'
  // Whoever is signed out sees another page first.
  if (atFirst === null && !isLoading && state.show !== 'signed_out')
    setAtFirst(state.show === 'ready' ? idsOf(state.data) : [])
  const hasLate = atFirst !== null && state.show === 'ready' && idsOf(state.data).some((id) => !atFirst.includes(id))
  return { isLoading, atFirst: atFirst ?? [], hasLate }
}

export const cameThen = <Id>(atFirst: Id[], id: Id): Came => (atFirst.includes(id) ? 'first' : 'later')
