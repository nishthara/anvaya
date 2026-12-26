import { afterEach, beforeEach, expect, it } from 'vitest'
import { PASSWORD } from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeCircle, closePlainly, goesForGood, seeClosedCircles } from '../support/closing'
import { must } from '../support/people'
import {
  casesOf,
  disputedPost,
  onlyCase,
  openAgain,
  postOf,
  safeFamily,
  shutDown,
  takeOrder,
  twoAdmins,
} from '../support/safety'
import type { SafeFamily } from '../support/safety'
import { writes } from '../support/timelines'

const HIDDEN = { ok: false, error: 'not_found' }
let family: SafeFamily
let first: Someone
let second: Someone
beforeEach(async () => {
  family = await safeFamily()
  ;({ first, second } = await twoAdmins(family.world))
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const closes = () => closeCircle(family.arjun.call, family.circle, family.circle.name, { password: PASSWORD })
const circlesOf = async ({ call }: Someone) => must(await call('seeCircles', {})).items.map(({ id }) => id as string)
const closedOnes = async () => must(await seeClosedCircles(family.arjun.call)).items
const isThere = async () =>
  (await family.world.db.query('select 1 from circle where id = $1', [family.circle.id])).rows.length === 1

it('nobody can close or bring back one that an admin has closed', async () => {
  const { arjun, circle } = family
  await disputedPost(family)
  const { id } = await onlyCase(first.call)
  must(await shutDown(first.call, id, 'circle', 'now'))
  expect(await closes()).toEqual(HIDDEN)
  expect(await closePlainly(arjun.call, circle)).toEqual(HIDDEN)
  expect(await closedOnes()).toEqual([])
  expect(await bringBack(arjun.call, circle)).toEqual(HIDDEN)
  must(await openAgain(second.call, id, 'circle'))
  expect(await circlesOf(arjun)).toEqual([circle.id])
})

it('one that the family closed first stays closed to them while an admin closes it too, and isn’t deleted', async () => {
  const { world, arjun, meera, circle } = family
  await disputedPost(family)
  const { id } = await onlyCase(first.call)
  must(await closes())
  must(await shutDown(first.call, id, 'circle', 'now'))
  expect(await closedOnes()).toEqual([])
  expect(await bringBack(arjun.call, circle)).toEqual(HIDDEN)
  await goesForGood(world)
  expect(await isThere()).toBe(true)

  // The admin opens only what the admin closed.
  must(await openAgain(first.call, id, 'circle'))
  for (const one of [arjun, meera]) expect(await circlesOf(one)).toEqual([])
  expect(await closedOnes()).toMatchObject([{ id: circle.id }])
  must(await bringBack(arjun.call, circle))
  for (const one of [arjun, meera]) expect(await circlesOf(one)).toEqual([circle.id])
})

it('one that both have closed has all its days again from the moment the admin opens it', async () => {
  const { world, arjun, meera, circle } = family
  await disputedPost(family)
  const { id } = await onlyCase(first.call)
  must(await closes())
  const [was] = await closedOnes()
  must(await shutDown(first.call, id, 'circle', 'now'))
  await goesForGood(world)
  must(await openAgain(first.call, id, 'circle'))
  const [now] = await closedOnes()
  const days = (Date.parse(now?.goneForGoodAt ?? '') - Date.now()) / 86_400_000
  expect(Math.round(days)).toBe(30)
  expect(now?.goneForGoodAt).not.toBe(was?.goneForGoodAt)
  await world.cleanUp()
  expect(await isThere()).toBe(true)
  must(await bringBack(arjun.call, circle))
  for (const one of [arjun, meera]) expect(await circlesOf(one)).toEqual([circle.id])
})

it('closing it, and its going for good, end neither a case nor what an order keeps', async () => {
  const { world, meera, circle } = family
  const kept = await writes(meera.call, 'The old house', [circle])
  await world.settle()
  must(await takeOrder(first.call, postOf(kept)))
  const before = (await casesOf(first.call)).map(({ id }) => id)
  must(await closes())
  expect((await casesOf(first.call)).map(({ id }) => id)).toEqual(before)
  await goesForGood(world)
  expect(await isThere()).toBe(false)
  expect((await casesOf(first.call)).map(({ id }) => id)).toEqual(before)
  expect((await world.db.query('select 1 from post where id = $1', [kept])).rows).toHaveLength(1)
})
