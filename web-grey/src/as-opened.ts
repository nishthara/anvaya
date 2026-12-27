import type { CircleAtHome } from '@anvaya/shared'
import type { Home, NewPerson, NewThing } from '../../web/src/flows'

/** What home shows while it is open, and what there is by now. */
export interface AtHome {
  home: Home
  /** Whoever something is asked about, at the top of home. */
  people: NewPerson[]
}

const idsOf = ({ home: { whatsNew, circles, envelopes }, people }: AtHome) =>
  new Set<string>([
    ...whatsNew.all.map(({ key }) => key),
    ...people.map(({ key }) => key),
    ...[...circles, ...envelopes].map(({ id }) => id),
  ])
const newIn = (circles: CircleAtHome[]) => circles.filter(({ hasNew }) => hasNew).map(({ id }) => id)

/** Whether anything has come that isn't shown yet. */
export function hasCome(opened: AtHome, now: AtHome): boolean {
  const known = idsOf(opened)
  const wasNew = newIn(opened.home.circles)
  const { openedAgainAt } = now.home.me
  return (
    [...idsOf(now)].some((id) => !known.has(id)) ||
    newIn(now.home.circles).some((id) => !wasNew.includes(id)) ||
    (openedAgainAt !== undefined && openedAgainAt !== opened.home.me.openedAgainAt)
  )
}

/**
 * What isn't there any more: somebody opened it on another phone, or took it away. Only its place stays, since what was
 * taken away may not be read any longer.
 */
export interface Gone {
  thing: (one: NewThing) => boolean
  /** A circle or an envelope. */
  other: (id: string) => boolean
}
export function goneFrom({ home: { whatsNew, circles, envelopes } }: AtHome): Gone {
  const there = new Set<string>([...circles, ...envelopes].map(({ id }) => id))
  return {
    // Also while nobody knows, because home got no answer. It comes back into its place with the next one.
    thing: ({ key }) => !whatsNew.all.some((one) => one.key === key),
    other: (id) => !there.has(id),
  }
}

/** Everything where it was when home was opened, with today's names. */
export function asOpened({ home: opened }: AtHome, { home: now }: AtHome): Home {
  const { first, others, isMore, isNothing } = opened.whatsNew
  const today = (one: NewThing) => now.whatsNew.all.find(({ key }) => key === one.key) ?? one
  return {
    ...opened,
    me: opened.me,
    circles: opened.circles.map((circle) => {
      const { pinned, lastArrivedAt, hasNew } = circle
      return { ...(now.circles.find(({ id }) => id === circle.id) ?? circle), pinned, lastArrivedAt, hasNew }
    }),
    envelopes: opened.envelopes.map((one) => now.envelopes.find(({ id }) => id === one.id) ?? one),
    whatsNew: { ...now.whatsNew, first: first && today(first), others: others.map(today), isMore, isNothing },
  }
}

/** Of a list with the newest first: older ones go below what is shown, and whatever else has come waits. */
export function inPlace(opened: NewThing[], now: NewThing[]): { shown: NewThing[]; hasCome: boolean } {
  const known = new Set(opened.map(({ key }) => key))
  const others = now.filter(({ key }) => !known.has(key))
  const last = opened.at(-1)
  const older = last ? others.filter(({ at }) => at <= last.at) : []
  return {
    shown: [...opened.map((one) => now.find(({ key }) => key === one.key) ?? one), ...older],
    hasCome: older.length < others.length,
  }
}
