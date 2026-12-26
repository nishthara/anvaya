import type { CircleId } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createFakeSignIn } from '../../api/src/integrations/fake'
import type { DatabasePort } from '../../api/src/integrations/ports'
import { newPerson, PASSWORD, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeAccount, closeCircle, closePlainly, seeClosedCircles } from '../support/closing'
import { accepts, joins } from '../support/invitations'
import { must } from '../support/people'
import { createPost } from '../support/timelines'
import { realDatabase } from './support/database'
import { createOutside } from './support/servers'
import type { Outside, Server } from './support/servers'

const database = realDatabase()
const ROUNDS = 8

let outside: Outside
let server: Server
let arjun: Someone
let meera: Someone

beforeEach(async () => {
  await database().pool.query('truncate person, circle cascade')
  outside = createOutside(database())
  server = outside.startServer()
  arjun = await newPerson(server, 'Arjun')
  meera = await newPerson(server, 'Meera')
})
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})
const isIn = async ({ call }: Someone, circleId: CircleId) => (await call('seeCircle', { circleId })).ok
const both = async (who: Someone = meera) => {
  const circle = must(await startAlone(arjun.call, 'Raman family'))
  await database().pool.query(`insert into circle_member (circle_id, person_id, role) values ($1, $2, 'core')`, [
    circle.id,
    who.id,
  ])
  return circle
}

it('a post of theirs and a plain yes from their other phone at once: either the post is there, or the circle is closed', async () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const circle = await both()
    const [posted, closed] = await Promise.all([
      createPost(arjun.call, { text: 'The old house', circleIds: [circle.id] }),
      closePlainly(arjun.call, circle),
    ])
    expect(posted.ok).toBe(!closed.ok)
    expect(await isIn(arjun, circle.id)).toBe(!closed.ok)
    if (!closed.ok) expect(closed.error).toBe('circle_not_empty')
  }
}, 60_000)

/** A copy of the backend whose next change of a circle has begun, and waits just before it holds the circle. */
function lateServer() {
  const { port } = database()
  let [begins, goOn] = [(): void => undefined, (): void => undefined]
  const hasBegun = new Promise<void>((resolve) => (begins = resolve))
  const mayGoOn = new Promise<void>((resolve) => (goOn = resolve))
  let isLate = false
  const late: DatabasePort = {
    query: (sql, params) => port.query(sql, params),
    transaction: (work) =>
      port.transaction((tx) =>
        work({
          transaction: (inner) => tx.transaction(inner),
          query: async (sql, params) => {
            if (isLate && sql.includes(HOLDS_A_CIRCLE)) {
              begins()
              await mayGoOn
            }
            return tx.query(sql, params)
          },
        }),
      ),
  }
  const waits = () => (isLate = true)
  return { late, waits, hasBegun, goOn }
}
const HOLDS_A_CIRCLE = 'from circle where id = $1 for'

it.each(['with an account', 'with a new account'])(
  'joining %s, begun before the closing and going on after it: nobody comes in',
  async (how) => {
    const signIn = createFakeSignIn()
    const { late, waits, hasBegun, goOn } = lateServer()
    const slow = createOutside({ port: late }, signIn)
    const servers = {
      slow: slow.startServer({ sendsEmail: false }),
      usual: createOutside(database(), signIn).startServer({ sendsEmail: false }),
    }
    const ravi = await newPerson(servers.usual, 'Ravi')
    const kamala = await newPerson(servers.slow, 'Kamala')
    const circle = must(await startAlone(ravi.call, 'Raman family'))
    const who = { kind: 'new', name: 'Kamala', callName: 'Paati', language: 'ta-IN' } as const
    const token = must(await ravi.call('invite', { circleId: circle.id, who })).linkUrl?.split('#')[1] ?? ''
    waits()
    const joining =
      how === 'with an account'
        ? accepts(kamala.call, token)
        : joins(servers.slow.browser(), token, { email: 'new@example.com', password: PASSWORD })
    await hasBegun
    must(await closePlainly(ravi.call, circle))
    goOn()
    expect(await joining).toEqual({ ok: false, error: 'link_unusable' })
    const { rows } = await database().pool.query('select person_id from circle_member where removed_at is null')
    expect(rows).toEqual([])
    await slow.settle()
    expect(slow.problems).toEqual([])
  },
)

it('two bring it back at once: one does, and everybody is in it once', async () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const circle = await both()
    must(await closePlainly(arjun.call, circle))
    const done = await Promise.all([bringBack(arjun.call, circle), bringBack(meera.call, circle)])
    expect(done.filter(({ ok }) => ok)).toHaveLength(1)
    for (const one of [arjun, meera]) expect(await isIn(one, circle.id)).toBe(true)
  }
}, 60_000)

it('one closes their account while the other brings it back: the circle never has nobody to run it', async () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const ravi = await newPerson(server, `Ravi${String(round)}`)
    const circle = await both(ravi)
    must(await closeCircle(arjun.call, circle, circle.name, { password: PASSWORD }))
    const [back, gone] = await Promise.all([
      bringBack(arjun.call, circle),
      closeAccount(ravi.call, { password: PASSWORD }),
    ])
    expect([back.ok, gone.ok]).toEqual([true, true])
    const { members } = must(await arjun.call('seeCircle', { circleId: circle.id }))
    expect(members.map(({ id }) => id)).toEqual([arjun.id])
  }
}, 60_000)

it('the last one with an account goes while bringing it back: nothing hangs, and nothing is left', async () => {
  for (let round = 0; round < ROUNDS; round += 1) {
    const ravi = await newPerson(server, `Ravi${String(round)}`)
    const alone = must(await startAlone(ravi.call, 'Only for Ravi'))
    must(await closePlainly(ravi.call, alone))
    const [, gone] = await Promise.all([bringBack(ravi.call, alone), closeAccount(ravi.call, { password: PASSWORD })])
    expect(gone.ok).toBe(true)
    expect((await database().pool.query('select 1 from circle where id = $1', [alone.id])).rows).toEqual([])
  }
  expect(must(await seeClosedCircles(arjun.call)).items).toEqual([])
}, 60_000)
