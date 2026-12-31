import type { CanBeTakenDown, CircleId, DownHere, TakenDown, TakenDownId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { runs } from './askable'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { createPage } from './page'
import type { KeptPage, PageState } from './page'
import { safetyTroubleWith } from './report'
import type { SafetyTrouble } from './report'
import { restsWhenMoved } from './second-tap'
import { createStill } from './still'
import type { Still } from './still'
import { together } from './together'

export type { CanBeTakenDown }
/** Why they may. The words say it, and what becomes of the thing afterwards depends on it. */
export type Since = 'child' | 'runs'
export interface TakingDownPage {
  /**
   * Where they may take it out, once for each reason: `child` when a child of theirs is allowed there, and `runs` when
   * they run the circle. So a circle can be there twice: offer both, or somebody has to say something untrue of their
   * child. Without any, offer nothing, and don't say why.
   */
  places: { circleId: CircleId; name: string; since: Since }[]
  doing: 'nothing' | 'working'
  /** At `not_found` it isn't there any more. */
  trouble: SafetyTrouble | null
  /** Where it is gone now. */
  takenFrom: CircleId | null
}
export interface TakingDownFlow extends KeptPage<TakingDownPage> {
  /** Ask once before. It goes for everybody in that circle at once. Says whether it worked. */
  take: (circleId: CircleId, since: Since) => Promise<boolean>
}

type Did<T> = Pick<T & TakingDownPage, 'doing' | 'trouble'>
const NOTHING = { doing: 'nothing', trouble: null } as const

/** Those of these circles where a child of theirs is, or that they run. */
async function placesFor(call: Call, circleIds: readonly CircleId[]): Promise<Result<TakingDownPage['places']>> {
  const all = await together(call('seeProfile', {}), call('seeCircles', {}))
  if (!all.ok) return all
  const [me, { items: circles }] = all.data
  const places: TakingDownPage['places'] = []
  for (const circle of circles.filter(({ id }) => circleIds.includes(id))) {
    const { id, name } = circle
    const children = await call('seeCircleChildren', { circleId: id })
    if (!children.ok) return children
    const isTheirs = children.data.items.some(({ parents }) => parents.some(({ personId }) => personId === me.id))
    if (isTheirs) places.push({ circleId: id, name, since: 'child' })
    if (runs(circle, me.id)) places.push({ circleId: id, name, since: 'runs' })
  }
  return { ok: true, data: places }
}

/** "Not right for my child", and "Take it out of this circle", about somebody else's post or memory. `circleIds`: where the page shows it, as in `Entry.circles`. */
export function createTakingDown(call: Call, what: CanBeTakenDown, circleIds: readonly CircleId[]): TakingDownFlow {
  const did = hold<Omit<TakingDownPage, 'places'>>({ ...NOTHING, takenFrom: null })
  const page = createPage(() => placesFor(call, circleIds))
  const state = madeOf([page, did], (): PageState<TakingDownPage> => {
    const seen = page.now()
    return seen.show === 'ready' ? { show: 'ready', data: { places: seen.data, ...did.now() } } : seen
  })
  const takeOut = (circleId: CircleId, since: Since): Promise<Result<unknown>> => {
    if (since === 'child') return call('takeDown', { circleId, what })
    return what.kind === 'post'
      ? call('takeOutPost', { circleId, postId: what.id })
      : call('takeOutMemory', { circleId, memoryId: what.id })
  }
  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close, kept: page.kept },
    async take(circleId, since) {
      if (did.now().doing === 'working') return false
      did.set({ doing: 'working', trouble: null, takenFrom: null })
      const taken = await takeOut(circleId, since)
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
  /** A line may just have moved under a finger. Only turn the buttons off: what else changes would move too. */
  isResting: boolean
  /**
   * The last one first. It says whose it was and when, and never what was in it. Every line stays where it is until the
   * page is opened again.
   */
  things: Still<TakenDown>[]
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
  const still = createStill<TakenDown>()
  const page = createPage(() => call('seeTakenDown', {}))
  // Something new comes in above the others.
  const rests = restsWhenMoved(page, ({ items }) => still(items).map(({ id }) => id))
  const state = madeOf([rests, page, did], (): PageState<TakenDownPage> => {
    const seen = page.now()
    return seen.show === 'ready'
      ? { show: 'ready', data: { things: still(seen.data.items), ...did.now(), isResting: rests.now() } }
      : seen
  })
  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close, kept: page.kept },
    async letItBack(takenDownId) {
      const seen = state.now()
      const isOver = seen.show === 'ready' && seen.data.things.some((one) => one.id === takenDownId && one.isOver)
      if (isOver || rests.now() || did.now().doing === 'working') return false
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
