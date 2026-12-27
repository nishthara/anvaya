import { beforeEach, expect, it, vi } from 'vitest'
import { createSomebodyNew } from '../../web/src/flows/somebody-new'
import { relativeIn, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { accepts } from '../support/invitations'
import { bothParents, childrenIn, keepFromNewcomer, letNewcomerSee, seeNewcomers, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
let ravi: Someone
let flow: ReturnType<typeof createSomebodyNew>
beforeEach(async () => {
  on = await twoCircles()
  await bothParents(on, [on.cousins])
  ravi = await relativeIn(on.world, on.cousins, 'Ravi')
  flow = createSomebodyNew(on.arjun.call, on.cousins.id, 60_000)
  await flow.open()
  const [first] = page().cards
  expect(await flow.answer(first?.key ?? '', 'yes')).toBe(true)
  expect(page().did).toMatchObject({ is: 'yes', waitsFor: ['Meera'] })
})
function page() {
  const now = flow.now()
  if (now.show !== 'ready') throw new Error(now.show)
  return now.data
}
const sees = async () => must(await childrenIn(ravi.call, on.cousins)).items.length === 1
const saysDone = () => page().did?.is === 'yes' && page().did?.waitsFor.length === 0
const idFor = async (one: Someone) => must(await seeNewcomers(one.call)).items[0]?.id ?? ''

it('says that it is done once it is', async () => {
  must(await letNewcomerSee(on.meera.call, on.child.id, await idFor(on.meera)))
  await flow.open()
  expect([await sees(), saysDone()]).toEqual([true, true])
  flow.close()
})

it('says nothing of a no of the other parent', async () => {
  const before = page().did
  must(await keepFromNewcomer(on.meera.call, on.child.id, await idFor(on.meera)))
  await flow.open()
  expect(page().did).toEqual(before)
  flow.close()
})

it('doesn’t say that it is done after "not now" on their other phone', async () => {
  must(await keepFromNewcomer(on.arjun.call, on.child.id, await idFor(on.arjun)))
  await flow.open()
  expect([await sees(), saysDone()]).toEqual([false, false])
  flow.close()
})

async function leavesAndComesBack(looksMeanwhile: boolean) {
  must(await send(on.meera.call, 'removeMember', { circleId: on.cousins.id, personId: ravi.id }))
  if (looksMeanwhile) await flow.open()
  const who = { kind: 'new', name: 'Ravi', callName: 'Ravi', language: 'ta-IN' }
  const again = must(await send<{ linkUrl: string }>(on.meera.call, 'invite', { circleId: on.cousins.id, who }))
  must(await accepts(ravi.call, again.linkUrl.split('#')[1] ?? ''))
  await flow.open()
  expect([await sees(), saysDone()]).toEqual([false, false])
  flow.close()
}

it('doesn’t say that it is done when they left and came back', () => leavesAndComesBack(false))

it('doesn’t say so either to somebody who looked while they were gone', () => leavesAndComesBack(true))
