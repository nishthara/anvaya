import { beforeEach, expect, it, vi } from 'vitest'
import { removeChild } from '../support/children'
import { relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { createMemory, put, seeMemory } from '../support/memories'
import { allowChild, askWhoseChild, keepChildOut, saysOfAll, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { writes } from '../support/timelines'
import { asksWhoseChild } from '../support/world'

/**
 * SPEC 30.20 and 30.24 together. The post is only in the first circle, and the memory with it is in both. The child comes
 * to the second one, where nobody has said yet whose child it is. Nobody there may read from the memory that there is one.
 */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let on: TwoCircles
let id: string
let seen: unknown[]
beforeEach(async () => {
  on = await twoCircles()
  const { world, meera, child, cousins, circle } = on
  must(await allowChild(meera.call, child.id, circle))
  const things = [put('post', await writes(meera.call, 'Her first step', [circle], { forChildId: child.id }))]
  id = must(await createMemory(meera.call, { title: 'Our year', things, circleIds: [cousins.id, circle.id] })).id
  await world.settle()
  await world.tick()
  await asksWhoseChild(world)
  seen = []
})
const looks = async (who: Someone) => {
  await on.world.settle()
  seen.push(must(await seeMemory(who.call, id)).someForOthers)
}
const allowed = async () => must(await allowChild(on.meera.call, on.child.id, on.cousins))
const confirmed = async () => {
  must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.suresh))
  await saysOfAll(on.suresh.call, true)
}
const LEAVES = {
  'the child is taken out of the circle': async () => must(await keepChildOut(on.meera.call, on.child.id, on.cousins)),
  'the profile is removed': async () => must(await removeChild(on.meera.call, on.child.id)),
}

it.each(
  Object.entries(LEAVES).flatMap(([how, leaves]) => [
    { how, leaves, says: true },
    { how, leaves, says: false },
  ]),
)('reads the same to somebody who was there before, when $how, after a yes: $says', async ({ leaves, says }) => {
  const kavya = await relativeIn(on.world, on.cousins, 'Kavya')
  await looks(kavya)
  await allowed()
  await looks(kavya)
  if (says) await confirmed()
  await looks(kavya)
  await leaves()
  await looks(kavya)
  expect(seen).toEqual([false, false, false, false])
})

it('reads the same to somebody who came meanwhile and may not see the child', async () => {
  await allowed()
  const ravi = await relativeIn(on.world, on.cousins, 'Ravi')
  await looks(ravi)
  await confirmed()
  await looks(ravi)
  must(await removeChild(on.meera.call, on.child.id))
  await looks(ravi)
  expect(seen).toEqual(seen.map(() => seen[0]))
})
