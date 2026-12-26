import type { DatabasePort } from '../../integrations/ports'
import { createChildCircles } from './circles'
import { createNewcomers } from './newcomers'
import { createParents } from './parents'
import { createChildProfiles } from './profiles'
import { createShelf } from './shelf'
import type { ShelfNeeds } from './shelf'
import { createReadForChild } from './stories'
import type { ChildStoriesNeeds } from './stories'
import { createWhose } from './whose'
import type { WhoseNeeds } from './whose'
import { createChildView } from './view'
import type { ViewNeeds } from './view'
import { createChildPhones } from './view-time'

export { parentComes } from './known'
export { A_CHILD_WAITS, settle } from './waiting'
export { endAllIn, holdBeforeTheyGo, holdChildrenOf } from './ending'
export { handOverShown, hearsWhoItIs } from './showing'
export { endViewsOf, VIEW_IS_OVER } from './view-time'
export { emptyShelves, forgetEveryChildOf, takeChildrenAlong } from './forgetting'

export type ChildrenNeeds = ChildStoriesNeeds &
  Pick<ShelfNeeds, 'jobs' | 'stories' | 'linkSecret'> &
  Pick<ViewNeeds, 'waysIn'> &
  Pick<WhoseNeeds, 'tellDoubt' | 'wake'> & { db: DatabasePort; now: () => Date }

/** What an adult keeps for their own child, and what the child gets. Owns: child, guardian, child_circle, child_shown,
 * child_shelf, child_view, whose_child, child_known, child_asked, child_doubt. */
export function createChildren(needs: ChildrenNeeds) {
  return {
    profiles: createChildProfiles(needs.db),
    circles: createChildCircles(needs.db, needs.now),
    parents: createParents(needs.db, needs.now),
    whose: createWhose(needs),
    newcomers: createNewcomers(needs.db),
    shelf: createShelf({ ...needs, read: createReadForChild(needs) }),
    view: createChildView(needs),
    phones: createChildPhones(needs.db),
  }
}

export type Children = ReturnType<typeof createChildren>
