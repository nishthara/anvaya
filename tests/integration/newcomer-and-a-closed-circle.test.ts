import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PASSWORD, relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeCircle } from '../support/closing'
import { allowChild, childrenIn, letNewcomerSee, seeNewcomers, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { seePost, writes } from '../support/timelines'

/** SPEC 30.20 in a circle that whoever ran it closes, and brings back. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
const EMPTY = { items: [], next: null }

let on: TwoCircles
let ravi: Someone
let post: string
let asked: string
beforeEach(async () => {
  on = await twoCircles()
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
  post = await writes(on.meera.call, 'Her first step', [on.cousins], { forChildId: on.child.id })
  ravi = await relativeIn(on.world, on.cousins, 'Ravi')
  await on.world.settle()
  asked = must(await seeNewcomers(on.meera.call)).items[0]?.id ?? ''
  must(await closeCircle(on.meera.call, on.cousins, on.cousins.name, { password: PASSWORD }))
})
afterEach(() => {
  expect(on.world.problems).toEqual([])
})
const seesPost = async ({ call }: Someone) => (await seePost(call, post)).ok
const seesChild = async ({ call }: Someone) => must(await childrenIn(call, on.cousins)).items.length === 1

it('nobody is asked about whoever was new there, and no yes to them counts', async () => {
  expect(asked).not.toBe('')
  expect(must(await seeNewcomers(on.meera.call))).toEqual(EMPTY)
  expect(await letNewcomerSee(on.meera.call, on.child.id, asked)).toEqual({ ok: false, error: 'not_found' })
})

it('once it is back, a new yes is for everybody who is there, and brings nothing old to anybody', async () => {
  must(await bringBack(on.meera.call, on.cousins))
  expect(must(await seeNewcomers(on.meera.call))).toEqual(EMPTY)
  for (const one of [ravi, on.suresh]) expect([await seesChild(one), await seesPost(one)]).toEqual([false, false])
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
  await on.world.settle()
  expect(must(await seeNewcomers(on.meera.call))).toEqual(EMPTY)
  for (const one of [ravi, on.suresh]) expect([await seesChild(one), await seesPost(one)]).toEqual([true, false])
})

it('whoever comes after that new yes is new again', async () => {
  must(await bringBack(on.meera.call, on.cousins))
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
  const kavya = await relativeIn(on.world, on.cousins, 'Kavya')
  expect(await seesChild(kavya)).toBe(false)
  expect(must(await seeNewcomers(on.meera.call)).items).toMatchObject([{ person: { personId: kavya.id } }])
})
