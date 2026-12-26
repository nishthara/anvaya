import type { Circle, CircleId, Member, Newcomer, PersonId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { createPage, troubleWith } from './page'
import type { KeptPage, PageState, PageTrouble, Refused } from './page'
import { together } from './together'

/** Everything that is asked about one new person in one circle. One answer, and nobody asks again. */
export interface NewPerson {
  /** The same as long as they are there. Whoever leaves and comes back is new again. */
  key: string
  circle: { id: CircleId; name: string }
  personId: PersonId
  /** As the one who reads calls them. */
  name: string
  /** They took a place that was kept, so it could be anybody: "Yes, that's Suresh", and "No, that isn't Suresh". */
  isKept: boolean
  /** The reader's children who are hidden from them, and nothing has been said about it yet. */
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
  /** What was said last. After a yes, `waitsFor` are the parents whose yes is still missing, by their names. */
  did: { is: NewPersonAnswer; name: string; children: string[]; waitsFor: (string | null)[] } | null
}
export interface SomebodyNewPage extends Did {
  cards: NewPerson[]
}
export interface SomebodyNewFlow extends KeptPage<SomebodyNewPage>, Flow<PageState<SomebodyNewPage>> {
  answer: (key: string, what: NewPersonAnswer) => Promise<boolean>
}

const NO_SECOND_TAP_MS = 500

type There = Pick<Circle, 'id' | 'name' | 'members'>
const isAbout = (circle: There, member: Member) => (one: Newcomer) =>
  one.circle.id === circle.id && one.person?.personId === member.id
const nobodyHasSaid = ({ saidYes, isLater }: Newcomer) => !saidYes && !isLater

/** Whoever the reader invited can already read what is private between the two, so without a child nothing is asked. */
function cardOf(circle: There, member: Member, newcomers: Newcomer[]): NewPerson[] {
  const about = newcomers.filter(isAbout(circle, member))
  const isKept = member.confirmed === 'waiting' || about.some(({ isUnconfirmed }) => isUnconfirmed)
  const children = about.filter(nobodyHasSaid).map((newcomer) => ({ name: newcomer.child.name, newcomer }))
  if (!isKept && children.length === 0) return []
  const { id: personId, name, callName } = member
  const { id, name: circleName } = circle
  const key = [id, personId].join(' ')
  return [{ key, circle: { id, name: circleName }, personId, name: callName ?? name, isKept, children }]
}

export const newPeopleIn = (circles: There[], newcomers: Newcomer[]): NewPerson[] =>
  circles.flatMap((circle) => circle.members.flatMap((member) => cardOf(circle, member, newcomers)))

const whyNot = (error: Refused): SomebodyNewTrouble => (error === 'not_found' ? 'look_again' : troubleWith(error))

/** For the home, or for the page of one circle. */
export function createSomebodyNew(call: Call, circleId?: CircleId): SomebodyNewFlow {
  const said = hold<Did>({ isWorking: false, trouble: null, did: null })
  const page = createPage(async () => {
    const all = await together(call('seeCircles', {}), call('seeNewcomers', {}))
    if (!all.ok) return all
    const [{ items: circles }, { items: newcomers }] = all.data
    const here = circles.filter(({ id }) => circleId === undefined || id === circleId)
    return { ok: true, data: { cards: newPeopleIn(here, newcomers), newcomers } }
  })
  const state = madeOf([page, said], (): PageState<SomebodyNewPage> => {
    const seen = page.now()
    return seen.show === 'ready' ? { show: 'ready', data: { cards: seen.data.cards, ...said.now() } } : seen
  })
  const seen = () => {
    const now = page.now()
    return now.show === 'ready' ? now.data : { cards: [], newcomers: [] }
  }

  /** One after the other, up to the first that doesn't arrive. */
  async function each(asks: (() => Promise<Result<unknown>>)[]): Promise<Result<unknown>> {
    for (const ask of asks) {
      const done = await ask()
      if (!done.ok) return done
    }
    return { ok: true, data: null }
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

  function waitsFor({ circle, personId }: NewPerson): (string | null)[] {
    const about = seen().newcomers.filter((one) => one.circle.id === circle.id && one.person?.personId === personId)
    return [...new Set(about.flatMap((one) => (one.saidYes ? one.waitsFor.map(({ name }) => name) : [])))]
  }

  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    kept: page.kept,
    async answer(key, what) {
      const card = seen().cards.find((one) => one.key === key)
      if (!card || said.now().isWorking) return false
      said.set({ isWorking: true, trouble: null, did: null })
      const done = await each(asksFor(card, what))
      // Also after a no: the first of two answers may have arrived.
      await page.open()
      const children = card.children.map(({ name }) => name)
      const did = done.ok ? { is: what, name: card.name, children, waitsFor: waitsFor(card) } : null
      const now = { trouble: done.ok ? null : whyNot(done.error), did }
      said.set({ isWorking: true, ...now })
      // The next card may slide up under the finger, and a second quick tap was meant for this one.
      if (seen().cards.length > 0) await new Promise((over) => setTimeout(over, NO_SECOND_TAP_MS))
      said.set({ isWorking: false, ...now })
      return done.ok
    },
  }
}
