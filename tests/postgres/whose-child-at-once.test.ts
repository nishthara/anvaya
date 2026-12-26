import type { Circle } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Result } from '../../web/src/api/client'
import { createChild, removeChild } from '../support/children'
import { leaveCircle, newPerson, send, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { linkToPlace } from '../support/confirming'
import { accepts } from '../support/invitations'
import {
  allowChild,
  answerWhoseChild,
  askParent,
  askWhoseChild,
  becomeParent,
  BUJJI,
  childrenIn,
  keepChildOut,
  seeWhoseChild,
} from '../support/parents'
import { must } from '../support/people'
import { ASKS_WHOSE_CHILD } from '../support/whose-child'
import { realDatabase } from './support/database'
import { inLine } from './support/in-line'
import { createOutside } from './support/servers'
import type { Outside } from './support/servers'

/** SPEC 30.23 to 30.26, and two things at once. */
const database = realDatabase()
type Change = () => Promise<Result<unknown>>
let outside: Outside
let tick: () => Promise<void>
let arjun: Someone
let meera: Someone
let appa: Someone
let nila: Someone
let circle: Circle
let childId: string

beforeEach(async () => {
  await database().pool.query('truncate person, circle, child_doubt cascade')
  await database().pool.query(ASKS_WHOSE_CHILD)
  outside = createOutside(database())
  const server = outside.startServer()
  tick = () => server.tick()
  arjun = await newPerson(server, 'Arjun')
  meera = await newPerson(server, 'Meera')
  appa = await newPerson(server, 'Raman')
  nila = await newPerson(server, 'Nila')
  circle = must(await startAlone(meera.call, 'Raman family'))
  const add = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'core')`
  for (const { id } of [arjun, appa, nila]) await database().pool.query(add, [circle.id, id])
  childId = must(await createChild(meera.call, circle, BUJJI)).id
  must(await allowChild(meera.call, childId, circle))
})
/** Two that wait for each other are ended by Postgres, and that is reported here. */
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})

/** Both wait for the child, and go on in this order. */
async function atOnce(...changes: Change[]) {
  const answers: Result<unknown>[] = []
  const keeps = (change: Change, place: number) => async () => {
    answers[place] = await change()
  }
  await inLine(database(), { table: 'child', id: childId }, ...changes.map(keeps))
  return answers
}
async function isAsked(one: Someone) {
  must(await askWhoseChild(meera.call, childId, circle, one))
  const id = must(await seeWhoseChild(one.call)).items[0]?.id ?? ''
  return (isTheirs: boolean) => () => answerWhoseChild(one.call, id, isTheirs)
}
const isSeen = async () => must(await childrenIn(nila.call, circle)).items.length > 0

it.each([true, false])('a yes and a no at the same moment: whoever is first counts, yes first: %s', async (isFirst) => {
  const [says, saysToo] = [await isAsked(arjun), await isAsked(appa)]
  const answers = await atOnce(...(isFirst ? [says(true), saysToo(false)] : [saysToo(false), says(true)]))
  expect(answers.map(({ ok }) => ok)).toEqual([true, true])
  expect(await isSeen()).toBe(isFirst)
  const { rows } = await database().pool.query('select hides from child_doubt')
  expect(rows).toEqual([{ hides: !isFirst }])
})

it('two answers of the same person are one, and two who say no make one doubt', async () => {
  const says = await isAsked(arjun)
  await atOnce(says(false), says(true))
  expect(await isSeen()).toBe(false)
  const saysToo = await isAsked(appa)
  await atOnce(saysToo(false), saysToo(false))
  const { rows } = await database().pool.query('select cardinality(said_no) as "no", version from child_doubt')
  expect(rows).toEqual([{ no: 2, version: 2 }])
})

it.each([true, false])(
  'a yes in the minute that an admin would hear of it leaves nothing to decide, first: %s',
  async (isFirst) => {
    const says = await isAsked(arjun)
    await database().pool.query(`update child_asked set asked_at = asked_at - interval '7 days'`)
    const looks: Change = async () => {
      await tick()
      return { ok: true, data: null }
    }
    await atOnce(...(isFirst ? [says(true), looks] : [looks, says(true)]))
    await tick()
    expect(await isSeen()).toBe(true)
    expect((await database().pool.query('select 1 from child_doubt')).rows).toEqual([])
  },
)

it.each<[string, Change]>([
  ['the child is taken out', () => keepChildOut(meera.call, childId, circle)],
  ['the profile is removed', () => removeChild(meera.call, childId)],
])('an answer as %s comes first or finds nothing', async (_how, ends) => {
  const says = await isAsked(arjun)
  const answers = await atOnce(ends, says(true))
  expect(answers).toMatchObject([{ ok: true }, { ok: false, error: 'not_found' }])
  expect(await isSeen()).toBe(false)
})

it.each([true, false])(
  'the other parent’s yes and somebody’s no: once somebody was asked, two parents aren’t enough, yes first: %s',
  async (isFirst) => {
    const says = await isAsked(appa)
    must(await askParent(meera.call, childId, arjun))
    const agrees = () => becomeParent(arjun.call, childId, [circle])
    const answers = await atOnce(...(isFirst ? [agrees, says(false)] : [says(false), agrees]))
    expect(answers.map(({ ok }) => ok)).toEqual([true, true])
    expect(await isSeen()).toBe(false)
  },
)

it.each([true, false])('a parent who comes in as the child is taken out opens nothing, first: %s', async (isFirst) => {
  // Somewhere they still meet, or he would hear nothing of her question.
  const other = must(await startAlone(meera.call, 'Another'))
  const add = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`
  await database().pool.query(add, [other.id, arjun.id])
  must(await askParent(meera.call, childId, arjun))
  must(await leaveCircle(arjun.call, circle))
  must(await becomeParent(arjun.call, childId, [circle]))
  const about = { circleId: circle.id, name: 'Arjun', callName: 'Kanna', language: 'en-IN' }
  const kept = must(await send<{ id: string }>(meera.call, 'addMember', about))
  const token = await linkToPlace(meera.call, circle, kept.id)
  const comes = () => accepts(arjun.call, token)
  const ends = () => keepChildOut(meera.call, childId, circle)
  const answers: Result<unknown>[] = []
  const keeps = (change: Change, place: number) => async () => {
    answers[place] = await change()
  }
  const line = { table: 'circle', id: circle.id }
  await inLine(database(), line, ...(isFirst ? [comes, ends] : [ends, comes]).map(keeps))
  expect(answers.map(({ ok }) => ok)).toEqual([true, true])
  expect(await isSeen()).toBe(false)
})
