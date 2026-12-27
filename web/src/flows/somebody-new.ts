import type { Circle, CircleId, Member, Newcomer, PersonId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { createPage, troubleWith } from './page'
import type { KeptPage, PageState, PageTrouble, Refused } from './page'
import { noSecondTap, restsWhenMoved } from './second-tap'
import type { Resting } from './second-tap'
import { together } from './together'

/** Everything that is asked about one new person in one circle. One answer, and nobody asks again. */
export interface NewPerson {
  /** This person in this circle. It stays the same when they leave and come back. */
  key: string
  circle: { id: CircleId; name: string }
  personId: PersonId
  /** As the one who reads calls them. */
  name: string
  /** They took a place that was kept, so it could be anybody: "Yes, that's Suresh", and "No, that isn't Suresh". */
  isKept: boolean
  /**
   * The reader's children who are hidden from them, and nothing has been said about it yet. Until it is said that it is
   * them, also those with a yes already: only then does that yes open anything, so the card still has to say so.
   */
  children: { name: string; newcomer: Newcomer }[]
}

/**
 * `yes`: it is them, and they may see the children, whichever of the two is asked. `only_them`: it is them, but they don't
 * see the children yet. `not_them`: that isn't them, and they see nothing. `not_now`: only about the children.
 */
export type NewPersonAnswer = 'yes' | 'only_them' | 'not_them' | 'not_now'
/** `look_again`: they have left, or came back since. What is shown now is how it is. */
export type SomebodyNewTrouble = 'look_again' | PageTrouble

interface Did {
  isWorking: boolean
  trouble: SomebodyNewTrouble | null
  /**
   * What was said last. After a yes, `waitsFor` are the parents whose yes is still missing, by their names. `notKnown` are
   * those of the children whom nobody but the parents sees there yet, because nobody has said whose they are. `sent`: their
   * answer about the child has arrived, and that is all we know. Only say thanks.
   */
  did: {
    is: NewPersonAnswer | 'sent'
    name: string
    children: string[]
    notKnown: string[]
    waitsFor: (string | null)[]
    /** Those it waited for at first. A page keeps room for that sentence, so that nothing below it moves later. */
    waited: (string | null)[]
  } | null
}
export interface SomebodyNewPage extends Did, Resting {
  cards: NewPerson[]
}
export interface SomebodyNewFlow extends KeptPage<SomebodyNewPage>, Flow<PageState<SomebodyNewPage>> {
  answer: (key: string, what: NewPersonAnswer) => Promise<boolean>
}

type There = Pick<Circle, 'id' | 'name' | 'members'>
const isAbout = (circle: There, member: Member) => (one: Newcomer) =>
  one.circle.id === circle.id && one.person?.personId === member.id
const isToSay = ({ saidYes, isLater, isUnconfirmed }: Newcomer) => !isLater && (!saidYes || isUnconfirmed)

/** Whoever the reader invited can already read what is private between the two, so without a child nothing is asked. */
function cardOf(circle: There, member: Member, newcomers: Newcomer[]): NewPerson[] {
  const about = newcomers.filter(isAbout(circle, member))
  const isKept = member.confirmed === 'waiting' || about.some(({ isUnconfirmed }) => isUnconfirmed)
  const children = about.filter(isToSay).map((newcomer) => ({ name: newcomer.child.name, newcomer }))
  if (!isKept && children.length === 0) return []
  const { id: personId, name, callName } = member
  const { id, name: circleName } = circle
  const key = [id, personId].join(' ')
  return [{ key, circle: { id, name: circleName }, personId, name: callName ?? name, isKept, children }]
}

export const newPeopleIn = (circles: There[], newcomers: Newcomer[]): NewPerson[] =>
  circles.flatMap((circle) => circle.members.flatMap((member) => cardOf(circle, member, newcomers)))

const whyNot = (error: Refused): SomebodyNewTrouble => (error === 'not_found' ? 'look_again' : troubleWith(error))

interface Went {
  done: { ok: true } | { ok: false; error: Refused; isHalf: boolean }
  hasLooked: boolean
}

/** What about them is still to be said there. Whoever left and came back is new again. */
const about = ({ circle, personId }: NewPerson, newcomers: Newcomer[]) =>
  newcomers.filter((one) => one.circle.id === circle.id && one.person?.personId === personId)

/** By their names, those whose yes is still missing after the reader's own. */
function missingFor(person: NewPerson, newcomers: Newcomer[]): (string | null)[] {
  return [
    ...new Set(about(person, newcomers).flatMap((one) => (one.saidYes ? one.waitsFor.map(({ name }) => name) : []))),
  ]
}

/** For the home, or for the page of one circle. With `everyMs`, it looks by itself while another parent's yes is missing. */
export function createSomebodyNew(call: Call, circleId?: CircleId, everyMs?: number): SomebodyNewFlow {
  const said = hold<Did>({ isWorking: false, trouble: null, did: null })
  let looks = 0
  /** Whom they said yes to last. */
  let lastYes: NewPerson | null = null
  let hasWaited = false

  /** Nobody is told of a yes. When nothing is missing any more, they may also have left, or the child may not be there now. */
  async function isSeenBy({ circle, personId, children }: NewPerson, circles: There[]): Promise<boolean> {
    const isHere = circles.some(({ id, members }) => id === circle.id && members.some((one) => one.id === personId))
    const there = isHere ? await call('seeCircleChildren', { circleId: circle.id }) : null
    if (!there?.ok) return false
    return children.every(({ newcomer }) => there.data.items.some(({ id }) => id === newcomer.child.id))
  }
  async function lookAtTheOthers(circles: There[], newcomers: Newcomer[]) {
    const missing = lastYes ? missingFor(lastYes, newcomers) : []
    hasWaited ||= missing.length > 0
    const isOver = hasWaited && lastYes !== null && about(lastYes, newcomers).length === 0
    const isSeen = isOver && lastYes !== null && (await isSeenBy(lastYes, circles))
    return { missing, isSeen }
  }

  const load = async () => {
    const look = ++looks
    const all = await together(call('seeCircles', {}), call('seeNewcomers', {}))
    if (!all.ok) return all
    const [{ items: circles }, { items: newcomers }] = all.data
    const here = circles.filter(({ id }) => circleId === undefined || id === circleId)
    const others = await lookAtTheOthers(circles, newcomers)
    return { ok: true as const, data: { cards: newPeopleIn(here, newcomers), newcomers, look, ...others } }
  }
  const page = createPage(
    load,
    everyMs === undefined ? undefined : ({ missing }) => (missing.length > 0 ? everyMs : undefined),
  )
  const rests = restsWhenMoved(page, ({ cards }) => cards.map(({ key }) => key))
  const isOff = () => said.now().isWorking || rests.now()
  const state = madeOf([rests, page, said], (): PageState<SomebodyNewPage> => {
    const seen = page.now()
    return seen.show === 'ready'
      ? {
          show: 'ready',
          data: { cards: seen.data.cards, ...said.now(), did: didBy(seen.data), isResting: rests.now() },
        }
      : seen
  })
  /** What was said last, with whom it waits for by now. */
  function didBy({ missing, isSeen }: { missing: (string | null)[]; isSeen: boolean }): Did['did'] {
    const { did } = said.now()
    if (did?.is !== 'yes' || did.waited.length === 0) return did
    return { ...did, is: missing.length > 0 || isSeen ? 'yes' : 'sent', waitsFor: missing }
  }
  const seen = () => {
    const now = page.now()
    return now.show === 'ready' ? now.data : { cards: [], newcomers: [], look: 0 }
  }

  /** One after the other, up to the first that doesn't arrive. */
  async function each(asks: (() => Promise<Result<unknown>>)[]) {
    for (const [arrived, ask] of asks.entries()) {
      const done = await ask()
      if (!done.ok) return { ok: false, error: done.error, isHalf: arrived > 0 } as const
    }
    return { ok: true } as const
  }

  /** The child first: once it is said that it is them, an older yes would let them see the child. */
  function asksFor({ circle, personId, isKept, children }: NewPerson, what: NewPersonAnswer) {
    const about = (name: 'letNewcomerSee' | 'keepFromNewcomer') =>
      children.map(
        ({ newcomer: { id, child } }) =>
          () =>
            call(name, { childId: child.id, newcomerId: id }),
      )
    const isThem = (is: boolean) => () => call('changeRelationship', { circleId: circle.id, personId, isThem: is })
    switch (what) {
      case 'yes':
        return [...about('letNewcomerSee'), ...(isKept ? [isThem(true)] : [])]
      case 'only_them':
        return [...about('keepFromNewcomer'), isThem(true)]
      case 'not_them':
        return [isThem(false)]
      case 'not_now':
        return about('keepFromNewcomer')
    }
  }

  /** After a yes the child may be shown already, so "didn't arrive" would be wrong. A card that stays asks the rest. */
  function isEnoughSaid({ key }: NewPerson, what: NewPersonAnswer) {
    const left = seen().cards.find((one) => one.key === key)
    return !left || (what === 'yes' && left.children.length === 0)
  }

  function howItWent(card: NewPerson, what: NewPersonAnswer, { done, hasLooked }: Went): Pick<Did, 'trouble' | 'did'> {
    const isEnough = !done.ok && done.isHalf && hasLooked && isEnoughSaid(card, what)
    if (!done.ok && !isEnough) return { trouble: whyNot(done.error), did: null }
    const is = isEnough || (what === 'yes' && !hasLooked) ? 'sent' : what
    const children = card.children.map(({ name }) => name)
    const notKnown = card.children.filter(({ newcomer }) => !newcomer.isChildKnown).map(({ name }) => name)
    const waitsFor = missingFor(card, seen().newcomers)
    return { trouble: null, did: { is, name: card.name, children, notKnown, waitsFor, waited: waitsFor } }
  }

  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    kept: page.kept,
    async answer(key, what) {
      const card = seen().cards.find((one) => one.key === key)
      if (!card || isOff()) return false
      said.set({ isWorking: true, trouble: null, did: null })
      const done = await each(asksFor(card, what))
      const before = looks
      ;[lastYes, hasWaited] = [what === 'yes' ? card : null, false]
      // Also after a no: the first of two answers may have arrived.
      await page.open()
      const now = howItWent(card, what, { done, hasLooked: seen().look > before })
      said.set({ isWorking: true, ...now })
      await noSecondTap(seen().cards.length > 0)
      said.set({ isWorking: false, ...now })
      return now.did !== null
    },
  }
}
