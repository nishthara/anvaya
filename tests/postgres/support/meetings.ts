import { afterEach, beforeAll, beforeEach, onTestFinished } from 'vitest'
import type { Result } from '../../../web/src/api/client'
import { newPerson, PASSWORD, startAlone } from '../../support/circles'
import { changePost } from '../../support/timelines'
import { closeAccount } from '../../support/closing'
import { must } from '../../support/people'
import { TALES } from '../../support/readings'
import { realDatabase } from './database'
import { createOutside } from './servers'
import type { Outside, Server } from './servers'
import { empties, tellsWhenSlow } from './slow'
import { endsAlone, stoppable } from './stopping'
import { aFamily, CORE_WRITES, JOINING, UNDOINGS, WRITES } from './writes'
import type { Family, People, Write } from './writes'

/** Leaving a circle has the most: 91, however many stories and files there are. */
const MOST_STEPS = 100
const briefly = (sql: string) => sql.replaceAll(/\s+/g, ' ').trim().slice(0, 90)

/** Two of these are done at once. Those that wait for each other are ended by Postgres, which the server reports. */
export const CHANGES: Record<string, Write> = {
  ...WRITES,
  ...CORE_WRITES,
  ...UNDOINGS,
  ...JOINING,
  startCircle: ({ ravi }) => startAlone(ravi.call, 'Another'),
  // Of the post that `sharePost` shares.
  changeSamePost: ({ ravi, myPostId }) => changePost(ravi.call, myPostId, { text: 'Changed' }),
}

/**
 * Each of these with every change. Only those that lock more than a row or two are asked for: the others only share their
 * locks with whatever isn't there. Every pair is a test of its own, so one that hangs is named, and more changes never
 * make a test too long.
 */
export const everyPair = (...names: string[]): [string, string][] =>
  names.flatMap((name) => Object.keys(CHANGES).map((other): [string, string] => [name, other]))

/**
 * For the tests of the order of locks. They are in several files, so that they run beside each other.
 */
export function meetings(database = realDatabase()) {
  let outside: Outside
  let server: Server
  let port: ReturnType<typeof stoppable>
  let people: People
  let accounts = 0

  beforeAll(async () => {
    port = stoppable(database().port)
    outside = createOutside({ port })
    // Everybody here is in one circle after another, for each place to stop at.
    server = outside.startServer({ tales: TALES, circlesPerPersonMax: 10_000, newAccountsDailyMax: 10_000 })
    people = {
      arjun: await newPerson(server, 'Arjun'),
      ravi: await newPerson(server, 'Ravi'),
      meera: await newPerson(server, 'Meera'),
      diya: await newPerson(server, 'Diya'),
    }
    // Their names are still being looked at, and the tables are emptied next.
    await outside.settle()
  })
  beforeEach(() => empties(database(), 'circle, post, memory, letter'))
  afterEach(async () => {
    await outside.settle()
    outside.problems.length = 0
  })

  async function newRavi(): Promise<People> {
    accounts += 1
    return { ...people, ravi: await newPerson(server, `Ravi${String(accounts)}`) }
  }

  /**
   * Holds one wherever it has just locked something, and lets the other run until it ends or has to wait. If both then
   * want what the other has, they would wait for ever. So this finds every pair that takes two locks in another order.
   */
  async function meet(
    one: Write,
    other: Write,
    who: () => Promise<People>,
    prepare: (family: Family) => Promise<unknown> = () => Promise.resolve(),
  ): Promise<string[]> {
    const stuck: string[] = []
    const watch = tellsWhenSlow(database())
    // Also when it throws, or is stopped.
    onTestFinished(watch.ends)
    for (let after = 1; after < MOST_STEPS; after += 1) {
      const step = `step ${String(after)}`
      watch.begins(step, 'making the family')
      const family: Family = await aFamily(database().pool, await who())
      await prepare(family)
      watch.begins(step, 'the first until it is held')
      const { at, goOn, ends } = await port.stop(() => one(family, { ...server, ...outside }), {
        after,
        onlyHolding: true,
      })
      if (at === null) {
        // Nothing stopped it and nobody was in its way, or a refusal would prove nothing.
        must(await ends)
        watch.ends()
        return stuck
      }
      watch.begins(`${step} after ${briefly(at)}`, 'the second while the first is held')
      const second = other(family, { ...server, ...outside })
      await endsAlone(database(), second)
      watch.begins(`${step} after ${briefly(at)}`, 'both until they end')
      goOn()
      const results: Result<unknown>[] = await Promise.all([ends, second])
      watch.begins(step, 'what is left in the background')
      await outside.settle()
      const why = outside.problems.splice(0).map(String)
      if (why.length > 0 || results.some((result) => !result.ok && result.error === 'internal')) {
        stuck.push(`${why.join(', ')} after: ${briefly(at)}`)
      }
    }
    throw new Error('It never ends')
  }

  const changeNamed = (name: string) => {
    const change = CHANGES[name]
    if (!change) throw new Error(`There is no ${name}`)
    return change
  }

  /** Where these two got stuck. The first runs while the other one is held at each of its stops. */
  const meetOne = (one: string, other: string) =>
    meet(changeNamed(other), changeNamed(one), () => Promise.resolve(people))

  /** The same, for one change that isn't in the list, in a family that is made ready for it. */
  const meetWith = (one: Write, other: string, prepare: (family: Family) => Promise<unknown>) =>
    meet(changeNamed(other), one, () => Promise.resolve(people), prepare)

  /** A new Ravi each time, because his account is gone afterwards. */
  const meetClosing = (one: Write, prepare?: (family: Family) => Promise<unknown>) =>
    meet(one, ({ ravi }) => closeAccount(ravi.call, { password: PASSWORD }), newRavi, prepare)

  return { meetOne, meetWith, meetClosing }
}
