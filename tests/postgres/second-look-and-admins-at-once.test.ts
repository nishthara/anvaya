import { afterEach, beforeEach, expect, it } from 'vitest'
import type { AdminCase } from '@anvaya/shared'
import { newPerson, PASSWORD, startAlone } from '../support/circles'
import { must } from '../support/people'
import { decide, dispute, mark, NOT_FOUND, onlyCase, postOf, seeCase, startAdmin } from '../support/safety'
import { seePost, writes } from '../support/timelines'
import { realDatabase } from './support/database'
import { createOutside } from './support/servers'
import type { Outside } from './support/servers'

const database = realDatabase()
const ROUNDS = 6
const DOUBT = mark('violence', 0.5)
let outside: Outside

beforeEach(async () => {
  await database().pool.query('truncate person, circle, admin_case, safety_look cascade')
  outside = createOutside(database())
})
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})

/** A family from the time before there was a second look, one admin, and two servers that have one now. */
async function before() {
  const old = outside.startServer({ hasSecondLook: false })
  const arjun = await newPerson(old, 'Arjun')
  const circle = must(await startAlone(arjun.call, 'Raman family'))
  const meera = await newPerson(old, 'Meera')
  await database().pool.query(`insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`, [
    circle.id,
    meera.id,
  ])
  const { id } = await newPerson(old, 'Lakshmi')
  const settings = { admins: [id], hasSecondLook: true }
  const servers = [outside.startServer(settings), outside.startServer(settings)] as const
  const admin = servers[0].browser()
  must(await admin('signIn', { email: 'lakshmi@example.com', password: PASSWORD }))
  must(await startAdmin(admin))
  // From now on nobody asks the old one for anything but to share.
  const phone = servers[1].browser()
  must(await phone('signIn', { email: 'arjun@example.com', password: PASSWORD }))
  const shares = async (text: string) => {
    const post = await writes(arjun.call, text, [circle])
    await outside.settle()
    return post
  }
  // Signing in wakes a server, and it would look at what is shared next.
  await outside.settle()
  return { phone, meera, admin, servers, shares }
}
const asked = () => outside.safety.asked.filter(({ pass }) => pass === 'judge')

it('a dispute at the moment when a second look begins is either too late, or only an admin opens it', async () => {
  const { phone, meera, servers, shares } = await before()
  for (let round = 0; round < ROUNDS; round++) {
    const post = await shares(`War ${String(round)} ${DOUBT}`)
    const [answer] = await Promise.all([dispute(phone, postOf(post)), ...servers.map(({ tick }) => tick())])
    must(answer)
    await outside.settle()
    for (const { tick } of servers) await tick()
    await outside.settle()
    const { rows } = await database().pool.query<{ decision: AdminCase['decision']; reasons: string[] }>(
      'select decision, reasons from admin_case where thing_id = $1',
      [post],
    )
    if (rows.length === 0) must(await seePost(meera.call, post))
    else {
      expect(rows).toEqual([{ decision: 'waiting', reasons: ['family_life'] }])
      expect(await seePost(meera.call, post)).toEqual(NOT_FOUND)
    }
  }
})

it('two servers at once ask for reasons once', async () => {
  const { phone, servers, shares } = await before()
  const post = await shares(`War ${DOUBT}`)
  must(await dispute(phone, postOf(post)))
  await Promise.all([...servers, ...servers].map(({ tick }) => tick()))
  await outside.settle()
  expect(asked()).toHaveLength(1)
})

it.each([
  ['fine', undefined],
  ['a child', { verdict: 'hold', about: 'child_sexual', reasons: ['cannot_tell'] }],
])('an admin who decides at that moment has the last word, when the judge says: %s', async (_, judge) => {
  const { phone, meera, admin, servers, shares } = await before()
  if (judge) outside.safety.answers.judge = judge
  for (let round = 0; round < ROUNDS; round++) {
    const decision = round % 2 ? 'open' : 'closed'
    const post = await shares(`War ${String(round)} ${DOUBT}`)
    must(await dispute(phone, postOf(post)))
    const { id } = await onlyCase(admin)
    const [answer] = await Promise.all([decide(admin, id, decision), ...servers.map(({ tick }) => tick())])
    // That a child is in it is news. Whoever saw the case before that is asked to look again, and decides then.
    if (judge && !answer.ok) {
      expect(answer).toEqual({ ok: false, error: 'look_again' })
      expect((await seePost(meera.call, post)).ok).toBe(false)
      must(await seeCase(admin, id))
      must(await decide(admin, id, decision))
    } else must(answer)
    await outside.settle()
    const { decision: now, why } = must(await seeCase(admin, id))
    const isSeen = (await seePost(meera.call, post)).ok
    // When the judge finds a child after "closed", that is news, and it waits once more. It never opens anything.
    if (why === 'child' && now === 'waiting') expect(isSeen).toBe(false)
    else expect([now, isSeen]).toEqual([decision, decision === 'open'])
    if (now === 'waiting') must(await decide(admin, id, 'closed'))
  }
})
