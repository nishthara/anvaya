import { beforeEach, expect, it, vi } from 'vitest'
import type { Child } from '../support/children'
import { send, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import {
  allowChild,
  askWhoseChild,
  aWeekGoesBy,
  BUJJI,
  keepChildOut,
  saysOfAll,
  seeDoubts,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { twoAdmins } from '../support/safety'
import { asksWhoseChild } from '../support/world'

/** SPEC 30.24 and 30.26: what an admin hears of a child depends on that child alone, and on no other family. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
let admin: Someone
beforeEach(async () => {
  on = await twoCircles()
  admin = (await twoAdmins(on.world)).first
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.circle))
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
  must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.suresh))
})
const doubts = async () => must(await seeDoubts(admin.call)).items

const ANSWERS = [
  ['a no', async () => saysOfAll(on.suresh.call, false)],
  ['silence', () => Promise.resolve()],
] as const

it.each(ANSWERS)(
  'an admin hears of %s, also while another family has a child whom nobody may see',
  async (_, answers) => {
    const { arjun, world } = on
    const home = must(await startAlone(arjun.call, 'Another family'))
    const other = must(await send<Child>(arjun.call, 'createChild', { circleId: home.id, ...BUJJI, name: 'Mango' }))
    must(await keepChildOut(arjun.call, other.id, home))
    await answers()
    await aWeekGoesBy(world)
    expect(await doubts()).toHaveLength(1)
  },
)

it.each(ANSWERS)('after %s no admin hears of a child who isn’t in that circle any more', async (_, answers) => {
  const { meera, child, cousins, world } = on
  await answers()
  must(await keepChildOut(meera.call, child.id, cousins))
  const before = world.email.sent.length
  await aWeekGoesBy(world)
  expect(await doubts()).toEqual([])
  expect(world.email.sent.length).toBe(before)
})
