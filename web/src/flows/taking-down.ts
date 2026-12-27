import type { CanBeTakenDown, CircleId, DownHere, PersonId, TakenDown, TakenDownId, TurnId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { runs } from './askable'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { createPage } from './page'
import type { KeptPage, PageState } from './page'
import { safetyTroubleWith } from './report'
import type { SafetyTrouble } from './report'
import { together } from './together'

/** A story is only for whoever runs the circle, and only hidden there: `useHiddenStories` shows it again. */
export type CanBeTakenOut = CanBeTakenDown | { kind: 'story'; id: TurnId }

export interface TakingDownPage {
  /**
   * Where they may take it out: `child` when a child of theirs is allowed there, or else `runs` when they run the circle.
   * Without any, offer nothing, and don't say why.
   */
  places: { circleId: CircleId; name: string; since: 'child' | 'runs' }[]
  doing: 'nothing' | 'working'
  /** At `not_found` it isn't there any more. */
  trouble: SafetyTrouble | null
  /** Where it is gone now. */
  takenFrom: CircleId | null
}
export interface TakingDownFlow extends KeptPage<TakingDownPage> {
  /** Ask once before. It goes for everybody in that circle at once. Says whether it worked. */
  take: (circleId: CircleId) => Promise<boolean>
}

type Did<T> = Pick<T & TakingDownPage, 'doing' | 'trouble'>
const NOTHING = { doing: 'nothing', trouble: null } as const

/** Those of these circles where a child of theirs is, or that they run. */
async function placesFor(
  call: Call,
  what: CanBeTakenOut,
  circleIds: readonly CircleId[],
): Promise<Result<TakingDownPage['places']>> {
  const all = await together(call('seeProfile', {}), call('seeCircles', {}))
  if (!all.ok) return all
  const [me, { items: circles }] = all.data
  const places: TakingDownPage['places'] = []
  for (const circle of circles.filter(({ id }) => circleIds.includes(id))) {
    const { id, name } = circle
    const theirs = what.kind === 'story' ? ({ ok: true, data: false } as const) : await hasTheirChild(call, id, me.id)
    if (!theirs.ok) return theirs
    if (theirs.data) places.push({ circleId: id, name, since: 'child' })
    else if (runs(circle, me.id)) places.push({ circleId: id, name, since: 'runs' })
  }
  return { ok: true, data: places }
}

async function hasTheirChild(call: Call, circleId: CircleId, me: PersonId): Promise<Result<boolean>> {
  const children = await call('seeCircleChildren', { circleId })
  if (!children.ok) return children
  return {
    ok: true,
    data: children.data.items.some(({ parents }) => parents.some(({ personId }) => personId === me)),
  }
}

/** "My child is in this", and "Take it out of this circle", about somebody else's post, memory or story. `circleIds`: where the page shows it, as in `Entry.circles`. */
export function createTakingDown(call: Call, what: CanBeTakenOut, circleIds: readonly CircleId[]): TakingDownFlow {
  const did = hold<Omit<TakingDownPage, 'places'>>({ ...NOTHING, takenFrom: null })
  const page = createPage(() => placesFor(call, what, circleIds))
  const state = madeOf([page, did], (): PageState<TakingDownPage> => {
    const seen = page.now()
    return seen.show === 'ready' ? { show: 'ready', data: { places: seen.data, ...did.now() } } : seen
  })
  const takeOut = (circleId: CircleId): Promise<Result<unknown>> => {
    const seen = page.now()
    const runsIt = seen.show === 'ready' && seen.data.some((one) => one.circleId === circleId && one.since === 'runs')
    if (what.kind === 'story') return call('takeOutStory', { circleId, turnId: what.id })
    if (!runsIt) return call('takeDown', { circleId, what })
    return what.kind === 'post'
      ? call('takeOutPost', { circleId, postId: what.id })
      : call('takeOutMemory', { circleId, memoryId: what.id })
  }
  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close, kept: page.kept },
    async take(circleId) {
      if (did.now().doing === 'working') return false
      did.set({ doing: 'working', trouble: null, takenFrom: null })
      const taken = await takeOut(circleId)
      did.set(
        taken.ok
          ? { ...NOTHING, takenFrom: circleId }
          : { ...NOTHING, trouble: safetyTroubleWith(taken.error), takenFrom: null },
      )
      return taken.ok
    },
  }
}

export interface TakenDownPage {
  /** The last one first. It says whose it was and when, and never what was in it. */
  things: TakenDown[]
  doing: 'nothing' | 'working'
  trouble: SafetyTrouble | null
}
export interface TakenDownFlow extends KeptPage<TakenDownPage> {
  /** Its author may share it there again. That shares nothing by itself. */
  letItBack: (id: TakenDownId) => Promise<boolean>
}

/** What they took down in a circle, as a parent or because they run it. */
export function createTakenDown(call: Call): TakenDownFlow {
  const did = hold<Did<TakenDownPage>>(NOTHING)
  const page = createPage(() => call('seeTakenDown', {}))
  const state = madeOf([page, did], (): PageState<TakenDownPage> => {
    const seen = page.now()
    return seen.show === 'ready' ? { show: 'ready', data: { things: seen.data.items, ...did.now() } } : seen
  })
  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close, kept: page.kept },
    async letItBack(takenDownId) {
      if (did.now().doing === 'working') return false
      did.set({ doing: 'working', trouble: null })
      const back = await call('letItBack', { takenDownId })
      if (back.ok || back.error === 'not_found') await page.open()
      did.set(back.ok ? NOTHING : { ...NOTHING, trouble: safetyTroubleWith(back.error) })
      return back.ok
    },
  }
}

export interface AskingBackState {
  doing: 'nothing' | 'working' | 'asked' | 'asked_admins'
  /** `changed`: an admin is only asked about it as it was when it was taken out. */
  trouble: SafetyTrouble | 'changed' | null
}
export interface AskingBackFlow extends Flow<AskingBackState> {
  ask: () => Promise<void>
  /** Only after their yes to an admin seeing this one thing. Afterwards look at the thing again. */
  askAdmins: () => Promise<void>
}

/** What to offer its author, for one line of `takenDown`. */
export const whatToAsk = ({ mayReturn, hasAsked, admins }: DownHere) => ({
  them: !mayReturn && !hasAsked,
  admins: !mayReturn && (admins === 'not_asked' || admins === 'ended'),
})

/** For its author. Nobody has to answer them. */
export function createAskingBack(call: Call, takenDownId: TakenDownId): AskingBackFlow {
  const state = hold<AskingBackState>(NOTHING)
  async function send(then: 'asked' | 'asked_admins', asking: () => Promise<Result<unknown>>) {
    if (state.now().doing === 'working') return
    state.set({ doing: 'working', trouble: null })
    const asked = await asking()
    if (asked.ok) state.set({ doing: then, trouble: null })
    else
      state.set({
        doing: 'nothing',
        trouble: asked.error === 'look_again' ? 'changed' : safetyTroubleWith(asked.error),
      })
  }
  return {
    now: state.now,
    watch: state.watch,
    ask: () => send('asked', () => call('askForItBack', { takenDownId })),
    askAdmins: () => send('asked_admins', () => call('askAdminsAboutIt', { takenDownId, letsAnAdminSeeIt: true })),
  }
}
