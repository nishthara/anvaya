import type { Circle, CircleId, Member, PersonId } from '@anvaya/shared'
import type { Call } from '../api/client'
import type { Asking, Writing } from './posting-state'

/** Somebody who could get a letter of their own. */
export interface Reader {
  personId: PersonId
  /** What the person writing calls them, such as "Appa". */
  name: string
  /**
   * `ask`: it goes, and waits until they have said that it is really them. After their `no` nothing private goes there.
   * `not_joined`: show them, but they can't be chosen.
   */
  may: 'yes' | 'ask' | 'no' | 'blocked' | 'not_joined'
  /** For whoever runs the circle, at `not_joined`: `link` asks them something, until their first story. Null: say neither. */
  instead: 'link' | 'invite' | null
  /** At `no`, when they said it on this page just now. Only then offer a yes once more, as after a slip. */
  wasNoHere: boolean
}

export interface ToWhom {
  /** Everybody in the `chosen` circles, or one person in one of them. To one person it is always a letter. */
  to: 'everybody' | 'one'
  /** All the others in that circle. Empty unless it is for `one`. */
  readers: Reader[]
  /** Null while nobody is chosen, and then it can't be sent. */
  reader: Reader | null
  /** Whether they are just saying who `reader` is. */
  answering: boolean
  /** It didn't arrive, so ask once more. */
  notAnswered: boolean
}

type Said = Pick<Member, 'id' | 'confirmed'>

export const TO_EVERYBODY: ToWhom = { to: 'everybody', readers: [], reader: null, answering: false, notAnswered: false }

const MOST_THREADS = 50

/** Who could get a letter, as far as this person may know. */
export function createWhom(call: Call) {
  /** Who told a story already. A private link is only for the first. */
  const hasTold = new Map<PersonId, boolean>()
  const blocked = new Set<PersonId>()
  const noHere = new Set<PersonId>()

  function readerOf({ id, name, callName, joined, confirmed }: Member, isCore: boolean): Reader {
    const told = hasTold.get(id)
    const instead = !isCore || joined || told === undefined ? null : told ? 'invite' : 'link'
    return {
      personId: id,
      name: callName ?? name,
      may: mayRead(id, joined, confirmed),
      instead,
      wasNoHere: noHere.has(id),
    }
  }

  function mayRead(id: PersonId, joined: boolean, confirmed: Member['confirmed']): Reader['may'] {
    if (!joined) return 'not_joined'
    if (blocked.has(id)) return 'blocked'
    return confirmed === 'waiting' ? 'ask' : confirmed === 'no' ? 'no' : 'yes'
  }

  /**
   * Which of these told a story. The backend can't be asked for it, so we look at what they may hear. The page for asking
   * says it too, if we are wrong. Null when we couldn't look.
   */
  async function whoTold(circle: Circle, people: PersonId[]): Promise<Set<PersonId> | null> {
    const seen = await call('seeThreads', { circleId: circle.id, limit: MOST_THREADS })
    if (!seen.ok) return null
    // Somebody else may have been asked instead, so what answers it is looked at.
    const answered = seen.data.items.filter(({ teller, waiting }) => !waiting && people.includes(teller.personId))
    const threads = await Promise.all(answered.map(({ id: threadId }) => call('seeThread', { threadId })))
    if (threads.some(({ ok }) => !ok)) return null
    const stories = threads.flatMap((thread) => (thread.ok ? thread.data.turns : []))
    return new Set(stories.filter(({ kind }) => kind === 'story').map(({ author }) => author.personId))
  }

  function readerIn(
    { circles, reader }: Pick<Writing, 'circles' | 'reader'>,
    circleId: CircleId | undefined,
  ): Reader | null {
    const members = circles.find(({ id }) => id === circleId)?.members ?? []
    const member = members.find(({ id }) => id === reader?.personId)
    return member ? readerOf(member, false) : null
  }

  /** Its `readers` as they are now, with nobody chosen who can't be. */
  function seen(now: Writing): Writing {
    if (now.to === 'everybody') return { ...now, readers: [], reader: null }
    const circle = now.circles.find(({ id }) => id === now.chosen[0])
    const isCore = circle ? runs(circle, now.me.id) : false
    const readers = (circle?.members ?? []).filter(({ id }) => id !== now.me.id).map((one) => readerOf(one, isCore))
    const reader = readers.find(({ personId }) => personId === now.reader?.personId)
    return { ...now, readers, reader: reader && reader.may !== 'not_joined' ? reader : null }
  }

  /** Null for somebody who can't be chosen. */
  function choose(now: Writing, personId: string | undefined): Writing {
    const one = now.readers.find((reader) => reader.personId === personId)
    return { ...now, reader: one && one.may !== 'not_joined' ? one : null }
  }

  /** What works instead for those who haven't joined. */
  async function lookInstead({ to, circles, chosen, me }: Writing, changed: () => void): Promise<void> {
    const circle = circles.find(({ id }) => to === 'one' && id === chosen[0])
    if (!circle || !runs(circle, me.id)) return
    const unknown = circle.members.filter(({ id, joined }) => !joined && !hasTold.has(id)).map(({ id }) => id)
    const told = unknown.length > 0 ? await whoTold(circle, unknown) : null
    if (!told) return
    for (const id of unknown) hasTold.set(id, told.has(id))
    changed()
  }

  return {
    readerIn,
    seen,
    /** The page as it is first shown. What works instead stands above other things to tap, so it doesn't come later. */
    async begin(first: Writing, personId: string | undefined): Promise<Writing> {
      const now = choose(first, personId)
      await lookInstead(now, () => undefined)
      return seen(now)
    },
    /** Null when it didn't arrive. */
    async say(circleId: CircleId, { personId }: Reader, isThem: boolean): Promise<Said | null> {
      const said = await call('changeRelationship', { circleId, personId, isThem })
      if (!said.ok) return null
      if (isThem) noHere.delete(personId)
      else noHere.add(personId)
      return said.data
    },
    answered(now: Asking, circleId: CircleId, said: Said | null): Asking {
      const circles = said ? withAnswer(now.circles, circleId, said) : now.circles
      const next = { ...now, circles, answering: false, notAnswered: !said }
      return next.show === 'writing' ? seen(next) : { ...next, reader: readerIn(next, circleId) }
    },
    choose,
    /** The backend knew better than what we were shown. */
    refused({ circles, chosen, reader }: Writing, error: 'said_not_them' | 'you_blocked_them'): Circle[] {
      if (!reader) return circles
      if (error === 'you_blocked_them') blocked.add(reader.personId)
      return error === 'said_not_them'
        ? withAnswer(circles, chosen[0], { id: reader.personId, confirmed: 'no' })
        : circles
    },
    lookInstead,
  }
}

const runs = ({ members }: Circle, me: PersonId) => members.some(({ id, role }) => id === me && role === 'core')

/** With what the person writing has said about somebody. */
const withAnswer = (circles: Circle[], circleId: string | undefined, changed: Said) =>
  circles.map((circle) =>
    circle.id === circleId
      ? {
          ...circle,
          members: circle.members.map((one) =>
            one.id === changed.id ? { ...one, confirmed: changed.confirmed } : one,
          ),
        }
      : circle,
  )
