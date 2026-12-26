import type { ChildCirclesState } from './child-circles'
import type { PageState, PageTrouble } from './page'

interface Loaded {
  show: PageState<unknown>['show']
}
interface Seen {
  places: ChildCirclesState
  newHere: Loaded
  phones: Loaded
}

export type PartsOfChild =
  | { is: 'loading' | 'signed_out' }
  | {
      is: 'there'
      /** Whether to speak of another parent at all: one is there or was asked, or somebody could be. */
      otherParent: boolean
      /** The last thing on the page. Null while nobody knows whether another parent looks after the child too. */
      end: 'remove' | 'step_back' | null
      /** Some of it didn't come. Say so in its place, with a way to try again, and show the rest. */
      missing: Extract<PageTrouble, 'offline' | 'failed'> | null
    }

/**
 * What a parent finds on the one page about a child. It waits for what stands above other buttons, or one moves away
 * from under a finger. The shelf and what was shared aren't here: each comes only once it is opened.
 */
export function partsOfChild({ places, newHere, phones }: Seen): PartsOfChild {
  const shown = [places.show, newHere.show, phones.show]
  if (shown.includes('signed_out')) return { is: 'signed_out' }
  if (shown.includes('loading')) return { is: 'loading' }
  return { is: 'there', ...about(places), missing: missingOf(shown) }
}

function about(places: ChildCirclesState) {
  if (places.show !== 'ready') return { otherParent: false, end: null }
  const { other, mayAsk } = places.data
  const end = other?.hasAgreed ? ('step_back' as const) : ('remove' as const)
  return { otherParent: other !== null || mayAsk.length > 0, end }
}

function missingOf(shown: string[]) {
  if (shown.includes('offline')) return 'offline'
  return shown.every((show) => show === 'ready') ? null : 'failed'
}
