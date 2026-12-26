import { beforeEach, expect, it, vi } from 'vitest'
import { removeChild } from '../support/children'
import { leaveCircle, relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { createMemory, put, seeMemory } from '../support/memories'
import { allowChild, askParent, becomeParent, keepChildOut, stepBack, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { writes } from '../support/timelines'

/** The post is only in the first circle, and the memory with it is in both. The child comes to the second one later, and goes. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let on: TwoCircles
let id: string
beforeEach(async () => {
  on = await twoCircles()
  const { world, meera, child, cousins, circle } = on
  must(await allowChild(meera.call, child.id, circle))
  const things = [put('post', await writes(meera.call, 'Her first step', [circle], { forChildId: child.id }))]
  id = must(await createMemory(meera.call, { title: 'Our year', things, circleIds: [cousins.id, circle.id] })).id
  await world.settle()
  await world.tick()
})
const more = async ({ call }: Someone) => must(await seeMemory(call, id)).someForOthers

it('says the same all along to somebody who was in the second circle before', async () => {
  const { world, meera, arjun, cousins, child } = on
  const kavya = await relativeIn(world, cousins, 'Kavya')
  const seen: unknown[] = []
  const looks = async () => {
    await world.settle()
    seen.push(await more(kavya))
  }
  await looks()
  must(await allowChild(meera.call, child.id, cousins))
  await looks()
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id, [cousins]))
  await looks()
  must(await stepBack(arjun.call, child.id))
  await looks()
  must(await keepChildOut(meera.call, child.id, cousins))
  await looks()
  must(await removeChild(meera.call, child.id))
  await looks()
  expect(seen).toEqual(seen.map(() => false))
})

it('says the same all along to somebody who comes while the child is there', async () => {
  const { world, meera, cousins, child } = on
  must(await allowChild(meera.call, child.id, cousins))
  const ravi = await relativeIn(world, cousins, 'Ravi')
  const seen = [await more(ravi)]
  must(await keepChildOut(meera.call, child.id, cousins))
  await world.settle()
  seen.push(await more(ravi))
  must(await allowChild(meera.call, child.id, cousins))
  await world.settle()
  seen.push(await more(ravi))
  must(await removeChild(meera.call, child.id))
  await world.settle()
  seen.push(await more(ravi))
  expect(seen).toEqual(seen.map(() => seen[0]))
})

it('says the same to somebody who came while the child was there when the parent leaves', async () => {
  const { world, meera, cousins, child } = on
  must(await allowChild(meera.call, child.id, cousins))
  const ravi = await relativeIn(world, cousins, 'Ravi')
  const before = await more(ravi)
  await leaveCircle(meera.call, cousins)
  await world.settle()
  const seen = await seeMemory(ravi.call, id)
  expect(JSON.stringify(seen)).not.toContain(before ? '"someForOthers":false' : '"someForOthers":true')
})
