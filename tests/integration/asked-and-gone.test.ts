import type { Circle } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { leaveCircle, removeMember, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import {
  allowChild,
  answerWhoseChild,
  askParent,
  askWhoseChild,
  aWeekGoesBy,
  becomeParent,
  childrenIn,
  circlesOf,
  saysOfAll,
  seeDoubts,
  seeWhoseChild,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { NOT_FOUND, twoAdmins } from '../support/safety'
import { joins } from '../support/timelines'
import { asksWhoseChild } from '../support/world'

/** Whoever goes from a circle stays a parent. What was asked there about the child, and said, waits for them. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
let family: Circle
/** Meera has said yes to the family's circle, which Arjun runs as well. Suresh is in it too. */
beforeEach(async () => {
  on = await twoCircles()
  family = on.circle
  await joins(on.world, family, on.suresh)
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, family))
})
const sees = async ({ call }: Someone, circle = family) =>
  must(await childrenIn(call, circle)).items.map(({ name }) => name)
const placeOf = async (by: Someone, circle: Circle) =>
  must(await circlesOf(by.call, on.child.id)).items.find(({ circleId }) => circleId === circle.id)
const asks = (circle = family) => askWhoseChild(on.meera.call, on.child.id, circle, on.suresh)
const asked = async () => must(await seeWhoseChild(on.suresh.call)).items

const GOES: Record<string, () => Promise<unknown>> = {
  leaves: async () => must(await leaveCircle(on.meera.call, family)),
  'is taken out': async () => must(await removeMember(on.arjun.call, family, on.meera.id)),
}
const comesBack = async () => {
  await joins(on.world, family, on.meera)
  must(await allowChild(on.meera.call, on.child.id, family))
}

it.each(Object.keys(GOES))('a question that nobody has answered: its parent %s, and comes back', async (how) => {
  must(await asks())
  const [before] = await asked()
  await GOES[how]?.()
  expect(await asked()).toEqual([])
  expect(await answerWhoseChild(on.suresh.call, before?.id ?? '', true)).toEqual(NOT_FOUND)
  await comesBack()
  expect(await sees(on.suresh)).toEqual([])
  await saysOfAll(on.suresh.call, true)
  expect(await sees(on.suresh)).toEqual(['Bujji'])
})

it.each(Object.keys(GOES))('a no stays when the parent %s and comes back, alone or as one of two', async (how) => {
  must(await asks())
  await saysOfAll(on.suresh.call, false)
  await GOES[how]?.()
  await comesBack()
  const alone = await placeOf(on.meera, family)
  expect(alone).toMatchObject({ isAllowed: true, parentIs: 'asked' })
  expect(await sees(on.suresh)).toEqual([])
  must(await askParent(on.meera.call, on.child.id, on.arjun))
  must(await becomeParent(on.arjun.call, on.child.id, [family]))
  expect(await sees(on.suresh)).toEqual([])
})

it('no admin hears of a no while the child is not there, and one does once it is again', async () => {
  const doubtsAfter = async (then: () => Promise<unknown>) => {
    const { first } = await twoAdmins(on.world)
    must(await asks())
    await saysOfAll(on.suresh.call, false)
    await GOES['is taken out']?.()
    await aWeekGoesBy(on.world)
    const away = must(await seeDoubts(first.call)).items.length
    await then()
    await on.world.tick()
    return [away, must(await seeDoubts(first.call)).items.length]
  }
  expect(await doubtsAfter(comesBack)).toEqual([0, 1])
})

it('one that was known stays known when its parent leaves and says yes again', async () => {
  must(await asks())
  await saysOfAll(on.suresh.call, true)
  expect(await sees(on.suresh)).toEqual(['Bujji'])
  await GOES.leaves?.()
  expect([await sees(on.suresh), await sees(on.arjun)]).toEqual([[], []])
  await comesBack()
  expect(await sees(on.suresh)).toEqual(['Bujji'])
})

it('whoever no longer runs the circle can still ask there', async () => {
  must(await setRole(on.arjun.call, family, on.meera.id, 'member'))
  must(await asks())
  await saysOfAll(on.suresh.call, true)
  expect(await sees(on.arjun)).toEqual(['Bujji'])
})
