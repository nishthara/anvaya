import type { Circle } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { AGE_BANDS, createChild, openView, removeChild } from '../support/children'
import { newPerson, PASSWORD, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { closeAccount, closeCircle } from '../support/closing'
import { has, writeTo } from '../support/letters'
import { allowChild, askParent, becomeParent, keepOutChildren } from '../support/parents'
import { must } from '../support/people'
import { realDatabase } from './support/database'
import { inLine, whileClosing } from './support/in-line'
import { createOutside } from './support/servers'
import type { Outside, Server } from './support/servers'

/** Meera closes her account, and is the only one in a circle where her child may be. That circle goes first. */
const database = realDatabase()
let outside: Outside
let server: Server
let arjun: Someone
let meera: Someone
let family: Circle
let alone: Circle

beforeEach(async () => {
  await database().pool.query('truncate person, circle cascade')
  outside = createOutside(database())
  server = outside.startServer()
  meera = await newPerson(server, 'Meera')
  arjun = await newPerson(server, 'Arjun')
  family = must(await startAlone(arjun.call, 'Raman family'))
  alone = must(await startAlone(meera.call, 'Only me'))
  const add = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'core')`
  await database().pool.query(add, [family.id, meera.id])
})
/** Two that wait for each other are ended by Postgres, and that is reported here. */
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})

const leavesTheFamily = async () => must(await meera.call('leaveCircle', { circleId: family.id }))
const closes = async () => must(await closeAccount(meera.call, { password: PASSWORD }))

it('while she hands another phone over', async () => {
  const child = must(await createChild(meera.call, family))
  must(await allowChild(meera.call, child.id, alone))
  await leavesTheFamily()
  const phone = server.browser()
  must(await phone('signIn', { email: 'meera@example.com', password: PASSWORD }))
  await inLine(database(), { table: 'child', id: child.id }, closes, () => openView(phone, child.id))
})

/** Two children of both, the one that is held first and the other. They are where the test says, and nowhere else. */
async function twoOfBoth(): Promise<[string, string]> {
  const about = { ageBand: AGE_BANDS[1], iAmTheirGuardian: true }
  const both = [
    must(await createChild(meera.call, family, { name: 'Kuttima', ...about })),
    must(await createChild(meera.call, family, { name: 'Bujji', ...about })),
  ]
  for (const { id } of both) {
    must(await askParent(meera.call, id, arjun))
    must(await becomeParent(arjun.call, id, []))
  }
  const [first, last] = both.map(({ id }) => id).toSorted()
  if (!first || !last) throw new Error('There are not two')
  return [first, last]
}

it('while the other parent makes a circle where she never was one without children', async () => {
  const his = must(await startAlone(arjun.call, 'His own'))
  const [first, last] = await twoOfBoth()
  for (const id of [first, last]) must(await allowChild(arjun.call, id, his))
  must(await allowChild(meera.call, last, alone))
  await inLine(database(), { table: 'child', id: last }, closes, async () =>
    must(await keepOutChildren(arjun.call, his)),
  )
})

it('while the other parent closes theirs, once the circle where they met has gone', async () => {
  const [first, last] = await twoOfBoth()
  must(await allowChild(meera.call, last, alone))
  // Closing holds every circle that somebody was ever in, so they take turns while they have one in common.
  await database().pool.query('delete from circle where id = $1', [family.id])
  await inLine(database(), { table: 'child', id: last }, closes, async () =>
    must(await closeAccount(arjun.call, { password: PASSWORD })),
  )
  const { rows } = await database().pool.query('select id from child where id = any($1::uuid[])', [[first, last]])
  expect(rows).toEqual([])
})

const ON_ANOTHER_PHONE: Record<string, (call: Call, childId: string) => Promise<unknown>> = {
  'opens the view of a child who is in no circle': (call, childId) => openView(call, childId),
  'removes a child who is in no circle': (call, childId) => removeChild(call, childId),
}
it.each(Object.keys(ON_ANOTHER_PHONE))('while she %s on another phone', async (does) => {
  const child = must(await createChild(meera.call, family))
  // So the child holds up nothing else of hers.
  await database().pool.query('delete from circle where id = $1', [family.id])
  const phone = server.browser()
  must(await phone('signIn', { email: 'meera@example.com', password: PASSWORD }))
  await whileClosing(database(), meera.id, closes, async () => ON_ANOTHER_PHONE[does]?.(phone, child.id))
  const { rows } = await database().pool.query('select id from child where id = $1', [child.id])
  expect(rows).toEqual([])
})

// Whom somebody asked whose child it is, and whether it is known, stays when a yes is taken back. It goes with the circle.
it('while the other parent removes a child who was once asked about in two circles of hers', async () => {
  const more = must(await startAlone(meera.call, 'Only me too'))
  // They close in this order.
  const [asked, known] = [alone.id, more.id].toSorted()
  const { id: childId } = must(await createChild(arjun.call, must(await startAlone(arjun.call, 'His own'))))
  const elsewhere = '00000000-0000-4000-8000-000000000000'
  await database().pool.query('insert into circle (id, name) values ($1, $2)', [elsewhere, 'Cousins'])
  // The removal stops at the first of these. By then it has what is known, and she has the question.
  for (const circleId of [elsewhere, asked]) {
    await database().pool.query(
      'insert into whose_child (child_id, circle_id, person_id, asked_by) values ($1, $2, $3, array[$4::uuid])',
      [childId, circleId, meera.id, arjun.id],
    )
  }
  const isKnown = `insert into child_known (child_id, circle_id, how) values ($1, $2, 'member')`
  await database().pool.query(isKnown, [childId, known])
  const removes = async () => must(await removeChild(arjun.call, childId))
  await inLine(database(), { table: 'whose_child', column: 'circle_id', id: elsewhere }, removes, closes)
})

/** A letter to one person stays with its reader when the circle has gone. So each closing account tells the other of it. */
it.each(['Arjun first', 'Meera first'] as const)(
  'while the other parent, whose letter she has, closes: %s',
  async (which) => {
    const [first, last] = await twoOfBoth()
    must(await allowChild(meera.call, last, alone))
    must(await writeTo(arjun.call, family, meera, 'For Meera'))
    await outside.settle()
    must(await closeCircle(arjun.call, family, family.name, { password: PASSWORD }))
    await outside.settle()
    // Until it is deleted for good. Letters to one person stay.
    await database().pool.query('delete from circle where id = $1', [family.id])
    expect((await has(meera.call)).letters).toEqual(['For Meera'])
    const letters = await database().pool.query('select 1 from letter')
    expect(letters.rowCount).toBe(1)
    const his = async () => must(await closeAccount(arjun.call, { password: PASSWORD }))
    const both = which === 'Arjun first' ? [his, closes] : [closes, his]
    await inLine(database(), { table: 'child', id: which === 'Arjun first' ? first : last }, ...both)
    const { rows } = await database().pool.query('select id from child where id = any($1::uuid[])', [[first, last]])
    expect(rows).toEqual([])
  },
)

/** The children of two circles that go one after the other, held by somebody else in the order of their ids. */
it('while she is alone in two circles, with another child in each', async () => {
  const his = must(await startAlone(arjun.call, 'His own'))
  const [first, last] = await twoOfBoth()
  const another = must(await startAlone(meera.call, 'Also me'))
  const [one, other] = [alone, another].toSorted((a, b) => (a.id < b.id ? -1 : 1))
  if (!one || !other) throw new Error('There are not two')
  for (const id of [first, last]) must(await allowChild(arjun.call, id, his))
  must(await allowChild(meera.call, last, one))
  must(await allowChild(meera.call, first, other))
  await inLine(database(), { table: 'child', id: last }, closes, async () =>
    must(await keepOutChildren(arjun.call, his)),
  )
})
