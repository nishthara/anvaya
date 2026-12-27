import type { Child, ChildCircle, ChildId, Circle, CircleId, Member, Named, Parent, PersonId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { nameIn } from './home'
import type { Kept } from './looking'
import { createPage, troubleWith } from './page'
import type { PageState, PageTrouble, Refused } from './page'
import { noSecondTap, restsWhenMoved } from './second-tap'
import type { Resting } from './second-tap'
import { together } from './together'

/**
 * `waits_for_me`: the other parent has said yes, and they haven't. `waits_for_other`: the other way round. We only know
 * that a yes is missing, so never write that somebody said no. `without_children`: no child can be in it.
 */
export type PlaceIs = 'allowed' | 'waits_for_me' | 'waits_for_other' | 'out' | 'without_children'
export interface ChildPlace {
  circleId: CircleId
  name: string
  is: PlaceIs
  /** Others whose yes is missing. */
  waitsFor: Named[]
  /** False when only the other parent is in it. Then its name is all there is to see, and it leads nowhere. */
  amIn: boolean
  /** The other parent, who has said yes to being one, is in it. */
  isOtherThere: boolean
  /** Why others there don't see the child yet, or `known`. For `asked`, say only that it waits: we never say that somebody said no. */
  parentIs: ChildCircle['parentIs']
  /** Whom this parent has asked there. With nobody in it and `parentIs` at `asked`, the other one has asked: name nobody. */
  asked: Named[]
  /**
   * Who can say there that this is their parent. Empty where nobody has to, and where they aren't themselves. Whoever
   * can't see the child there yet can't be asked either.
   */
  mayBeAsked: { personId: PersonId; name: string }[]
}

export type ChildCirclesTrouble = 'without_children' | 'parents_full' | 'last_parent' | 'asked_enough' | PageTrouble
interface Did {
  isWorking: boolean
  trouble: ChildCirclesTrouble | null
}
export interface ChildCirclesPage extends Did, Resting {
  child: Child
  places: ChildPlace[]
  /** The second parent, also while they haven't answered. Null when there is none, and then `mayAsk` has whom to ask. */
  other: Parent | null
  mayAsk: { personId: PersonId; name: string }[]
}
/** `stepped_back`: the child stays with the other parent, and this one sees nothing of the profile any more. */
export type ChildCirclesState = PageState<ChildCirclesPage> | { show: 'stepped_back'; name: string }

export interface ChildCirclesFlow extends Flow<ChildCirclesState> {
  open: () => Promise<void>
  close: () => void
  kept: Kept
  /** Say before that everybody there will see the nickname, and which of its parents are there. */
  allow: (circleId: CircleId) => Promise<boolean>
  /** Say before that people there no longer see the nickname or what was posted for the child, and what stays. */
  keepOut: (circleId: CircleId) => Promise<boolean>
  /**
   * Asks somebody there to say that this is their parent. Without an `other` parent, ask first who looks after the child.
   * What they choose is kept nowhere: it leads to `askParent` or to this. Say before that they will read the nickname.
   */
  askWhoseChild: (circleId: CircleId, personId: PersonId) => Promise<boolean>
  /** Say before that they can then decide as much as this one, and that nobody can put them out again. */
  askParent: (personId: PersonId) => Promise<boolean>
  /** Until they have answered. */
  takeBackAsking: () => Promise<boolean>
  /** Only while there is another parent. Otherwise offer to remove the profile. */
  stepBack: () => Promise<void>
}

const TROUBLE: Partial<Record<Refused, ChildCirclesTrouble>> = {
  circle_without_children: 'without_children',
  parents_full: 'parents_full',
  last_parent: 'last_parent',
  too_many_tries: 'asked_enough',
}
const whyNot = (error: Refused): ChildCirclesTrouble => TROUBLE[error] ?? troubleWith(error)

const NOBODY_ASKED = { parentIs: null, asked: [], mayBeAsked: [], isOtherThere: false }
const CAN_BE_ASKED: ChildCircle['parentIs'][] = ['to_ask', 'asked', 'from_before']

function placeOf(
  me: PersonId,
  mine: Set<CircleId>,
  { circleId, name, waitsFor, parentIs, asked, ...yes }: ChildCircle,
): ChildPlace {
  const waits = yes.saidYes ? 'waits_for_other' : 'waits_for_me'
  return {
    ...{ circleId, name, is: yes.isAllowed ? 'allowed' : waits, amIn: mine.has(circleId) },
    waitsFor: waitsFor.filter(({ personId }) => personId !== me),
    ...{ parentIs, asked, mayBeAsked: [], isOtherThere: false },
  }
}

/** Where somebody said yes first, and then their other circles. */
function placesOf(me: PersonId, circles: Circle[], said: ChildCircle[]): ChildPlace[] {
  const known = new Set(said.map(({ circleId }) => circleId))
  const others = circles.filter(({ id }) => !known.has(id))
  return [
    ...said.map((one) => placeOf(me, new Set(circles.map(({ id }) => id)), one)),
    ...others.map(({ id, name, withoutChildren }): ChildPlace => {
      return {
        circleId: id,
        name,
        is: withoutChildren ? 'without_children' : 'out',
        waitsFor: [],
        amIn: true,
        ...NOBODY_ASKED,
      }
    }),
  ]
}

/** Only somebody with an account can look after a child. */
function whoMayBeAsked(me: PersonId, members: Member[]): ChildCirclesPage['mayAsk'] {
  const others = members.filter(({ id, joined }) => joined && id !== me)
  const each = [...new Map(others.map((one) => [one.id, one])).values()]
  return each.map(({ id, name }) => ({ personId: id, name: nameIn(members, { personId: id, name }) ?? name }))
}

/** In which circles a child is allowed, and who says so. Each parent says it for themselves. */
export function createChildCircles(call: Call, childId: ChildId, everyMs?: number): ChildCirclesFlow {
  const did = hold<Did>({ isWorking: false, trouble: null })
  const steppedBack = hold<string | null>(null)
  const page = createPage(async () => {
    const arriving = call('seeNewcomers', {})
    const all = await together(
      ...[call('seeProfile', {}), call('seeCircles', {}), call('seeChild', { childId })],
      ...[call('seeChildCircles', { childId }), call('seeParents', { childId })],
    )
    if (!all.ok) return all
    const newcomers = await arriving
    const isNewIn = (circleId: CircleId, id: PersonId) =>
      newcomers.ok &&
      newcomers.data.items.some(
        ({ child: one, circle, person }) => one.id === childId && circle.id === circleId && person?.personId === id,
      )
    const [me, { items: circles }, child, { items: said }, { items: parents }] = all.data
    const members = membersOf(circles)
    const called = <T extends Named>(one: T): T => ({ ...one, name: nameIn(members, one) })
    const other = parents.map(called).find(({ personId }) => personId !== me.id) ?? null
    const isOtherThere = ({ circleId }: ChildPlace) =>
      other?.hasAgreed === true &&
      circles.some(({ id, members: there }) => id === circleId && there.some((one) => one.id === other.personId))
    const mayBeAsked = ({ circleId, parentIs, asked }: ChildPlace) => {
      if (!CAN_BE_ASKED.includes(parentIs)) return []
      const there = circles.find(({ id }) => id === circleId)?.members ?? []
      const known = [...asked, ...parents].map(({ personId }) => personId)
      return whoMayBeAsked(me.id, there).filter(
        ({ personId }) => !known.includes(personId) && !isNewIn(circleId, personId),
      )
    }
    const places = placesOf(me.id, circles, said).map((one) => ({
      ...{ ...one, waitsFor: one.waitsFor.map(called), asked: one.asked.map(called), mayBeAsked: mayBeAsked(one) },
      isOtherThere: isOtherThere(one),
    }))
    return { ok: true, data: { me, child, places, other, mayAsk: other ? [] : whoMayBeAsked(me.id, members) } }
  }, everyMs)
  const rests = restsWhenMoved(page, ({ places }) => places.map(({ circleId }) => circleId))
  const isOff = () => did.now().isWorking || rests.now()
  const state = madeOf([rests, page, did, steppedBack], (): ChildCirclesState => {
    const name = steppedBack.now()
    if (name !== null) return { show: 'stepped_back', name }
    const seen = page.now()
    return seen.show === 'ready'
      ? { show: 'ready', data: { ...seen.data, ...did.now(), isResting: rests.now() } }
      : seen
  })

  async function does(ask: () => Promise<Result<unknown>>): Promise<boolean> {
    if (isOff()) return false
    did.set({ isWorking: true, trouble: null })
    const done = await ask()
    // The other parent may have changed something meanwhile, so it is looked at anew after a no as well.
    if (done.ok || done.error !== 'offline') await page.open()
    const trouble = done.ok ? null : whyNot(done.error)
    did.set({ isWorking: true, trouble })
    // Another circle may have moved to this place, or the button is now the opposite.
    await noSecondTap(page.now().show === 'ready')
    did.set({ isWorking: false, trouble })
    return done.ok
  }

  return {
    now: state.now,
    watch: state.watch,
    async open() {
      if (steppedBack.now() === null) await page.open()
    },
    close: page.close,
    kept: page.kept,
    allow: (circleId) => does(() => call('allowChild', { childId, circleId })),
    keepOut: (circleId) => does(() => call('keepChildOut', { childId, circleId })),
    askWhoseChild: (circleId, personId) => does(() => call('askWhoseChild', { childId, circleId, personId })),
    askParent: (personId) => does(() => call('askParent', { childId, personId })),
    async takeBackAsking() {
      const seen = page.now()
      const other = seen.show === 'ready' ? seen.data.other : null
      if (!other || other.hasAgreed) return false
      return does(() => call('takeBackAsking', { childId, personId: other.personId }))
    },
    async stepBack() {
      const seen = page.now()
      if (seen.show !== 'ready' || isOff()) return
      did.set({ isWorking: true, trouble: null })
      const done = await call('stepBack', { childId })
      if (done.ok) {
        page.close()
        steppedBack.set(seen.data.child.name)
      }
      did.set({ isWorking: false, trouble: done.ok ? null : whyNot(done.error) })
    },
  }
}

const membersOf = (circles: { members: Member[] }[]) => circles.flatMap(({ members }) => members)
