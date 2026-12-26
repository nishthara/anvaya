import { afterEach, beforeEach, expect, it } from 'vitest'
import { newPerson, PASSWORD, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { must } from '../support/people'
import { decide, onlyCase, seeCase, startAdmin } from '../support/safety'
import { askAdmins, onlyDown } from '../support/taken-down'
import { writes } from '../support/timelines'
import { realDatabase } from './support/database'
import { createOutside } from './support/servers'
import type { Outside } from './support/servers'

/** SPEC 30.18: two admins who both saw that it waits. Whoever is second hears so, and a yes never undoes a no unseen. */
const database = realDatabase()
const ROUNDS = 12
let outside: Outside
let family: Awaited<ReturnType<typeof aFamily>>
beforeEach(async () => {
  await database().pool.query('truncate person, circle, admin_case cascade')
  outside = createOutside(database())
  family = await aFamily()
})
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})

/** Arjun runs the circle, and Meera writes there. Each admin is on a server of their own. */
async function aFamily() {
  const server = outside.startServer({ newAccountsDailyMax: 100 })
  const arjun = await newPerson(server, 'Arjun')
  const circle = must(await startAlone(arjun.call, 'Raman family'))
  const meera = await newPerson(server, 'Meera')
  await database().pool.query(`insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`, [
    circle.id,
    meera.id,
  ])
  const admins = [(await newPerson(server, 'Lakshmi')).id, (await newPerson(server, 'Kamala')).id]
  const comesIn = async (email: string) => {
    const call = outside.startServer({ admins }).browser()
    must(await call('signIn', { email, password: PASSWORD }))
    must(await startAdmin(call))
    return call
  }
  return {
    ...{ arjun, meera, circle },
    ...{ first: await comesIn('lakshmi@example.com'), second: await comesIn('kamala@example.com') },
  }
}

/** Something of Meera's is out of the circle, she has asked, and both admins have seen that it waits. */
async function bothSaw(round = 0) {
  const { arjun, meera, circle, first, second } = family
  await database().pool.query('truncate guess, admin_case cascade')
  await database().pool.query("update taken_down set admins_said = 'closed' where admins_said = 'waiting'")
  const id = await writes(meera.call, `The rain ${String(round)}`, [circle])
  await outside.settle()
  must(await arjun.call('takeOutPost', { circleId: circle.id, postId: id }))
  must(await askAdmins(meera.call, (await onlyDown(meera.call, { kind: 'post', id })).id))
  const caseId = (await onlyCase(first)).id
  must(await seeCase(second, caseId))
  const isOpen = async () => {
    const { rows } = await database().pool.query<{ open: boolean }>(
      'select lifted_at is not null as open from taken_down where id = $1',
      [caseId],
    )
    return rows[0]?.open
  }
  return { caseId, isOpen }
}
const answers = async (call: Someone['call'], caseId: string, says: 'open' | 'closed') => {
  const done = await decide(call, caseId, says)
  return done.ok ? 'decided' : done.error
}

it('a yes after a no that the other one hasn’t seen changes nothing, and they have to look again', async () => {
  const { first, second } = family
  const { caseId, isOpen } = await bothSaw()
  expect(await answers(first, caseId, 'closed')).toBe('decided')
  expect([await answers(second, caseId, 'open'), await isOpen()]).toEqual(['look_again', false])
  // Once they have seen the no, they can still say the other thing.
  must(await seeCase(second, caseId))
  expect([await answers(second, caseId, 'open'), await isOpen()]).toEqual(['decided', true])
})

it('the same answer twice is written down once, or the second hears of the first', async () => {
  const { first, second } = family
  const { caseId } = await bothSaw()
  expect(await answers(first, caseId, 'open')).toBe('decided')
  expect(await answers(second, caseId, 'open')).toBe('look_again')
})

it('a yes and a no of the same moment never end open after a no that counted', async () => {
  const { first, second } = family
  const wrong: unknown[] = []
  for (let round = 0; round < ROUNDS; round += 1) {
    const { caseId, isOpen } = await bothSaw(round)
    const both = [() => answers(first, caseId, 'closed'), () => answers(second, caseId, 'open')]
    const said = await Promise.all((round % 2 ? both : both.toReversed()).map((says) => says()))
    const [no, yes] = round % 2 ? said : said.toReversed()
    const end = { no, yes, open: await isOpen() }
    const isRight = (no === 'decided' && !end.open) || (no === 'look_again' && yes === 'decided' && end.open)
    if (!isRight || said.every((one) => one === 'decided')) wrong.push(end)
  }
  expect(wrong).toEqual([])
}, 120_000)
