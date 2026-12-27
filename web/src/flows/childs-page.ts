import type { ChildCirclesState } from './child-circles'
import type { NewHerePage } from './new-here'
import type { PageState, PageTrouble } from './page'

interface Loaded {
  show: PageState<unknown>['show']
}
export interface SeenOfChild {
  places: ChildCirclesState
  newHere: Loaded
  phones: Loaded
  shelf: Loaded
  /** The page was there a moment ago, so they may have typed or opened something. */
  wasThere: boolean
}

export type PartsOfChild =
  /** `gone` and `not_found`: the child isn't theirs any more, so nothing of the profile may stay. */
  | { is: 'loading' | 'signed_out' | 'gone' | 'not_found' }
  | {
      is: 'there'
      /** Whether to speak of another parent at all: one is there or was asked, or somebody could be. */
      otherParent: boolean
      /** The last thing on the page. Null while nobody knows whether another parent looks after the child too. */
      end: 'remove' | 'step_back' | null
      /** Some of it didn't come, or loads again. Say so in its place, with a way to try again, and show the rest. */
      missing: Extract<PageTrouble, 'offline' | 'failed'> | 'loading' | null
    }

/**
 * What a parent finds on the one page about a child. At first it waits for what stands above other buttons, or
 * one moves away from under a finger. What was shared isn't here: it comes only once it is opened.
 */
export function partsOfChild({ places, newHere, phones, shelf, wasThere }: SeenOfChild): PartsOfChild {
  const shown = [places.show, newHere.show, phones.show, shelf.show]
  if (shown.includes('signed_out')) return { is: 'signed_out' }
  for (const is of ['gone', 'not_found'] as const) if (shown.includes(is)) return { is }
  if (shown.includes('loading') && !wasThere) return { is: 'loading' }
  return { is: 'there', ...about(places), missing: missingOf(shown) }
}

function about(places: ChildCirclesState) {
  if (places.show !== 'ready') return { otherParent: false, end: null }
  const { other, mayAsk } = places.data
  const end = other?.hasAgreed ? ('step_back' as const) : ('remove' as const)
  return { otherParent: other !== null || mayAsk.length > 0, end }
}

function missingOf(shown: string[]) {
  if (shown.includes('loading')) return 'loading'
  if (shown.includes('offline')) return 'offline'
  return shown.every((show) => show === 'ready') ? null : 'failed'
}

type Off = Pick<NewHerePage, 'isWorking' | 'isResting'>
interface Seen {
  show: string
  data?: Off
}
const offWith = <S extends Seen>(seen: S, off: Off): S =>
  seen.data ? { ...seen, data: { ...seen.data, ...off } } : seen

/** Each stands beside the other, and pushes it when it comes. So while one of them takes no tap, neither does. */
export function workTogether(
  places: ChildCirclesState,
  newHere: PageState<NewHerePage>,
): [ChildCirclesState, PageState<NewHerePage>] {
  const is = (what: keyof Off) => [places, newHere].some((seen: Seen) => seen.data?.[what] === true)
  const off = { isWorking: is('isWorking'), isResting: is('isResting') }
  return [offWith(places, off), offWith(newHere, off)]
}
