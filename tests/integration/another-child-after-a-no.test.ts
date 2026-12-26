import { beforeEach, describe, expect, it, vi } from 'vitest'
import { removeChild } from '../support/children'
import type { Child } from '../support/children'
import { PASSWORD, relativeIn, send, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeCircle, goesForGood } from '../support/closing'
import {
  allowChild,
  askParent,
  askWhoseChild,
  aWeekGoesBy,
  becomeParent,
  BUJJI,
  childrenIn,
  circlesOf,
  decideDoubt,
  letsAllSee,
  saysOfAll,
  seeDoubts,
  seeWhoseChild,
  stepBack,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { startAdmin, twoAdmins } from '../support/safety'
import { asksWhoseChild } from '../support/world'

/** SPEC 30.24 and 30.26: a no is about these parents in this circle, whichever child they add. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
let nila: Someone
let admin: Someone
beforeEach(async () => {
  on = await twoCircles()
  nila = await relativeIn(on.world, on.cousins, 'Nila')
  admin = (await twoAdmins(on.world)).first
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
})
const names = async () => must(await childrenIn(nila.call, on.cousins)).items.map(({ name }) => name)
const parentIs = async (childId: string) => must(await circlesOf(on.meera.call, childId)).items[0]?.parentIs
const doubts = async (who = admin) => must(await seeDoubts(who.call)).items
const answers = async (who: Someone, isTheirs: boolean, childId = on.child.id) => {
  must(await askWhoseChild(on.meera.call, childId, on.cousins, who))
  await saysOfAll(who.call, isTheirs)
}
const another = async (name: string) => {
  const { meera, cousins } = on
  const child = must(await send<Child>(meera.call, 'createChild', { circleId: cousins.id, ...BUJJI, name }))
  must(await allowChild(meera.call, child.id, cousins))
  await letsAllSee(meera.call, child.id)
  return child.id
}

it('a child whom others see stays, also when a yes comes after a no about another one', async () => {
  await answers(on.arjun, true)
  const mango = await another('Mango')
  await answers(on.suresh, false, mango)
  await answers(nila, true)
  expect(await names()).toEqual(['Bujji'])
  expect(await parentIs(on.child.id)).toBe('known')
})

it('a no about a child whom others saw holds back the profile that is made anew, until an admin has decided', async () => {
  const { meera, arjun, suresh, child } = on
  await answers(arjun, true)
  await answers(suresh, false)
  must(await removeChild(meera.call, child.id))
  const mango = await another('Mango')
  await answers(arjun, true, mango)
  expect(await names()).toEqual([])
  await aWeekGoesBy(on.world)
  const its = (await doubts()).find(({ isGone }) => !isGone)
  if (!its) throw new Error('No admin was asked')
  must(await decideDoubt(admin.call, its, 'open'))
  expect(await names()).toEqual(['Mango'])
})

it.each([
  [true, ['Mango'], 'known'],
  [false, [], 'to_ask'],
])('two parents are enough for another child unless somebody said no, who said yes: %s', async (isTheirs, seen, is) => {
  const { meera, arjun, suresh, cousins, child } = on
  await answers(nila, true)
  await answers(suresh, isTheirs)
  must(await removeChild(meera.call, child.id))
  const mango = await another('Mango')
  must(await askParent(meera.call, mango, arjun))
  must(await becomeParent(arjun.call, mango, [cousins]))
  expect(await names()).toEqual(seen)
  expect(await parentIs(mango)).toBe(is)
})

it('somebody who stepped back can’t keep the child hidden with a no about a child of their own', async () => {
  const { meera, arjun, suresh, circle, cousins, child } = on
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id, [cousins]))
  must(await stepBack(arjun.call, child.id))
  const made = must(await send<Child>(arjun.call, 'createChild', { circleId: circle.id, ...BUJJI, name: 'Mine' }))
  must(await allowChild(arjun.call, made.id, cousins))
  must(await askWhoseChild(arjun.call, made.id, cousins, suresh))
  await saysOfAll(suresh.call, false)
  await letsAllSee(meera.call, child.id)
  await answers(nila, true)
  expect(await names()).toEqual(['Bujji'])
})

it('a no counts for the parent it is about, and not for the other one', async () => {
  const { meera, arjun, suresh, cousins, child } = on
  await answers(nila, true)
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id, [cousins]))
  must(await askWhoseChild(arjun.call, child.id, cousins, suresh))
  await saysOfAll(suresh.call, false)
  must(await stepBack(arjun.call, child.id))
  const mango = await another('Mango')
  await answers(nila, true, mango)
  expect(await names()).toEqual(['Bujji', 'Mango'])
})

it.each([
  ['is about them alone', false, ['Mango']],
  ['frees nobody whom an admin has decided about', true, []],
])('a no about somebody that comes after a week of silence %s', async (_, closes, seen) => {
  const { world, meera, arjun, suresh, cousins, child } = on
  must(await askWhoseChild(meera.call, child.id, cousins, suresh))
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id, [cousins]))
  must(await askWhoseChild(arjun.call, child.id, cousins, nila))
  await aWeekGoesBy(world)
  const [silent] = await doubts()
  if (!silent) throw new Error('No admin was asked')
  expect(silent.somebodySaidNo).toBe(false)
  if (closes) must(await decideDoubt(admin.call, silent, 'closed'))
  expect(must(await seeWhoseChild(nila.call)).items).toHaveLength(1)
  await saysOfAll(nila.call, false)
  expect(await doubts()).toMatchObject([{ somebodySaidNo: true }])
  must(await stepBack(arjun.call, child.id))
  const mango = await another('Mango')
  await answers(suresh, true, mango)
  expect(await names()).toEqual(seen)
})

it('nobody who has become a parent meanwhile says it of themselves', async () => {
  const { meera, arjun, cousins, child } = on
  must(await askWhoseChild(meera.call, child.id, cousins, arjun))
  must(await askParent(meera.call, child.id, arjun))
  expect(must(await seeWhoseChild(arjun.call)).items).toEqual([])
  must(await becomeParent(arjun.call, child.id, [cousins]))
  must(await stepBack(meera.call, child.id))
  expect(must(await seeWhoseChild(arjun.call)).items).toEqual([])
  expect(await names()).toEqual([])
})

it('nobody has to decide about silence once the profile is gone', async () => {
  must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.suresh))
  await aWeekGoesBy(on.world)
  expect(await doubts()).toHaveLength(1)
  must(await removeChild(on.meera.call, on.child.id))
  await on.world.tick()
  expect(await doubts()).toEqual([])
})

describe('when the circle is deleted', () => {
  const closes = async () => {
    const { arjun, meera, cousins } = on
    must(await setRole(meera.call, cousins, arjun.id, 'core'))
    must(await closeCircle(meera.call, cousins, 'Cousins', { password: PASSWORD }))
  }

  it('the no is there again once it is brought back, and until then no admin sees or decides anything', async () => {
    const { world, meera, arjun, suresh, cousins, child } = on
    await answers(suresh, false)
    await closes()
    const before = world.email.sent.length
    await aWeekGoesBy(world)
    expect(await doubts()).toEqual([])
    expect(world.email.sent.length).toBe(before)
    must(await bringBack(meera.call, cousins))
    must(await allowChild(meera.call, child.id, cousins))
    await letsAllSee(meera.call, child.id)
    await answers(arjun, true)
    expect(await names()).toEqual([])
    await world.tick()
    expect(await doubts()).toMatchObject([{ somebodySaidNo: true, decision: 'waiting' }])
  })

  it('the no goes with it for good, and an admin who was in it reads nothing then either', async () => {
    const { world, arjun, suresh } = on
    world.change({ admins: [suresh.id, admin.id] })
    must(await startAdmin(suresh.call))
    await answers(arjun, true)
    await answers(suresh, false)
    expect(await doubts()).toHaveLength(1)
    await closes()
    const before = world.email.sent.length
    await goesForGood(world)
    await world.tick()
    for (const who of [admin, suresh]) expect(await doubts(who)).toEqual([])
    expect(world.email.sent.length).toBe(before)
    expect((await world.db.query('select 1 from child_doubt')).rows).toEqual([])
  })
})
