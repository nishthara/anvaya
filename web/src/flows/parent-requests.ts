import type { ChildId, CircleId, ParentRequest, PersonId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import { createPage, troubleWith } from './page'
import type { KeptPage, PageState, PageTrouble, Refused } from './page'
import { restsWhenMoved } from './second-tap'
import type { Resting } from './second-tap'

/**
 * `guardian`: they haven't said that they are the parent or guardian. `full`: they look after 12 already. `look_again`: it
 * was taken back, or the circles have changed. What is shown now is how it is.
 */
export type RequestTrouble = 'guardian' | 'full' | 'look_again' | PageTrouble

interface Did {
  isWorking: boolean
  trouble: RequestTrouble | null
  /** What they said last, to say so. The request itself is gone from the list. */
  did: { is: 'agreed' | 'refused'; childId: ChildId; name: string } | null
}
/** Before they say yes. Nothing is ticked for them. */
export interface Ticked {
  isGuardian: boolean
  /** The circles that they switched on. */
  on: CircleId[]
}
export interface ParentRequestsPage extends Did, Resting {
  requests: ParentRequest[]
  /** For `tickedOn`. */
  ticks: Ticks
}

type Asks = Pick<ParentRequest, 'childId' | 'askedBy'>
type Ticks = ReadonlyMap<ChildId, Ticked & { askedBy: PersonId }>
/** Only for the question that they ticked it on. When somebody else asks for the same child, it is another one. */
export function tickedOn({ ticks }: Pick<ParentRequestsPage, 'ticks'>, { childId, askedBy }: Asks): Ticked {
  const it = ticks.get(childId)
  return it?.askedBy === askedBy.personId ? it : { isGuardian: false, on: [] }
}

export interface ParentRequestsFlow extends KeptPage<ParentRequestsPage> {
  /** `circleIds`: those that they switched on. The child goes from every other, so begin with all of them off, and say so. */
  agree: (childId: ChildId, yes: { isGuardian: boolean; circleIds: CircleId[] }) => Promise<boolean>
  refuse: (childId: ChildId) => Promise<boolean>
  /**
   * What they ticked, so that it outlasts a minute without a connection, when the page is covered. It is forgotten when
   * the question is gone, and when they are signed out or somebody else is here.
   */
  tick: (request: Asks, ticked: Ticked) => void
}

const TROUBLE: Partial<Record<Refused, RequestTrouble>> = { children_full: 'full', not_found: 'look_again' }

/** Who asks them to look after a child together. */
export function createParentRequests(call: Call): ParentRequestsFlow {
  const said = hold<Did>({ isWorking: false, trouble: null, did: null })
  // A new one rings. Only while nobody could be reached does it have to ask again by itself.
  const page = createPage(
    () => call('seeParentRequests', {}),
    () => undefined,
  )
  const ticks = hold<Ticks>(new Map())
  page.watch(() => {
    const seen = page.now()
    if (seen.show !== 'ready' && seen.show !== 'signed_out') return
    const items = seen.show === 'ready' ? seen.data.items : []
    const still = [...ticks.now()].filter(([id, by]) =>
      items.some(({ childId, askedBy }) => childId === id && askedBy.personId === by.askedBy),
    )
    if (still.length < ticks.now().size) ticks.set(new Map(still))
  })
  const rests = restsWhenMoved(page, ({ items }) => items.map(({ childId }) => childId))
  const isOff = () => said.now().isWorking || rests.now()
  const state = madeOf([rests, page, said, ticks], (): PageState<ParentRequestsPage> => {
    const seen = page.now()
    return seen.show === 'ready'
      ? {
          show: 'ready',
          data: { requests: seen.data.items, ticks: ticks.now(), ...said.now(), isResting: rests.now() },
        }
      : seen
  })

  async function answer(childId: ChildId, is: 'agreed' | 'refused', ask: () => Promise<Result<unknown>>) {
    const seen = page.now()
    const request = seen.show === 'ready' ? seen.data.items.find((one) => one.childId === childId) : undefined
    if (!request || isOff()) return false
    said.set({ isWorking: true, trouble: null, did: null })
    const done = await ask()
    if (done.ok || done.error === 'not_found') await page.open()
    said.set({
      isWorking: false,
      trouble: done.ok ? null : (TROUBLE[done.error] ?? troubleWith(done.error)),
      did: done.ok ? { is, childId, name: request.name } : null,
    })
    return done.ok
  }

  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    kept: page.kept,
    async agree(childId, { isGuardian, circleIds }) {
      if (!isGuardian) {
        said.set({ isWorking: false, trouble: 'guardian', did: null })
        return false
      }
      return answer(childId, 'agreed', () => call('becomeParent', { childId, iAmTheirGuardian: true, circleIds }))
    },
    tick({ childId, askedBy }, { isGuardian, on }) {
      ticks.set(new Map(ticks.now()).set(childId, { isGuardian, on, askedBy: askedBy.personId }))
    },
    refuse: (childId) => answer(childId, 'refused', () => call('stepBack', { childId })),
  }
}
