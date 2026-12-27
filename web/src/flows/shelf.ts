import type { ChildId, OnShelf, TurnId } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold, madeOf } from './held'
import { createPage, troubleWith } from './page'
import type { KeptPage, PageState, PageTrouble } from './page'
import { restsWhenMoved } from './second-tap'
import type { Resting } from './second-tap'

export interface Shelf extends Resting {
  /** One that isn't open has changed. The child can't open it until their adult has looked at it again. */
  stories: OnShelf[]
  isBusy: boolean
  trouble: PageTrouble | null
}
export interface ShelfFlow extends KeptPage<Shelf> {
  takeOff: (turnId: TurnId) => Promise<void>
}

/** What a child finds, as their adult sees it. */
export function createShelf(call: Call, childId: ChildId): ShelfFlow {
  const did = hold<Pick<Shelf, 'isBusy' | 'trouble'>>({ isBusy: false, trouble: null })
  const page = createPage(() => call('seeShelf', { childId }))
  const rests = restsWhenMoved(page, ({ items }) => items.map(({ turnId }) => turnId))
  const isOff = () => did.now().isBusy || rests.now()
  const now = (): PageState<Shelf> => {
    const seen = page.now()
    return seen.show === 'ready'
      ? { show: 'ready', data: { stories: seen.data.items, ...did.now(), isResting: rests.now() } }
      : seen
  }
  const state = madeOf([rests, page, did], now)
  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    kept: page.kept,
    async takeOff(turnId) {
      if (isOff()) return
      did.set({ isBusy: true, trouble: null })
      const done = await call('takeOffShelf', { childId, turnId })
      if (done.ok) await page.open()
      did.set({ isBusy: false, trouble: done.ok ? null : troubleWith(done.error) })
    },
  }
}
