import { beforeEach, expect, it, vi } from 'vitest'
import { removeChild } from '../support/children'
import { relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { createMemory, put, seeMemory } from '../support/memories'
import { allowChild, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { unsharePost, writes } from '../support/timelines'

/** SPEC 30.20 where the memory is in another circle than what is in it. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let on: TwoCircles
let id: string
let post: string
beforeEach(async () => {
  on = await twoCircles()
  const { world, meera, child, cousins, circle } = on
  must(await allowChild(meera.call, child.id, cousins))
  post = await writes(meera.call, 'Her first step', [cousins], { forChildId: child.id })
  const things = [put('post', post)]
  id = must(await createMemory(meera.call, { title: 'Our year', things, circleIds: [cousins.id, circle.id] })).id
  await world.settle()
  await world.tick()
})
const more = async ({ call }: Someone) => must(await seeMemory(call, id)).someForOthers

it('says the same before and after to somebody where the child never was', async () => {
  const { appa, meera, child, world } = on
  const before = await more(appa)
  must(await removeChild(meera.call, child.id))
  await world.settle()
  expect(await more(appa)).toBe(before)
})

it.each(['stays there', 'is taken out first'])('says the same to somebody new, when it %s', async (how) => {
  const { meera, child, cousins, world } = on
  const ravi = await relativeIn(world, cousins, 'Ravi')
  const seen = [await more(ravi)]
  if (how !== 'stays there') must(await unsharePost(meera.call, post, cousins))
  seen.push(await more(ravi))
  must(await removeChild(meera.call, child.id))
  await world.settle()
  seen.push(await more(ravi))
  expect(seen).toEqual([false, false, false])
})
