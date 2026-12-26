import { beforeEach, describe, expect, it, vi } from 'vitest'
import { removeChild } from '../support/children'
import type { Child } from '../support/children'
import { leaveCircle, relativeIn, send, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import {
  allowChild,
  aWeekGoesBy,
  answerWhoseChild,
  askParent,
  askWhoseChild,
  askWhoseDoubt,
  becomeParent,
  bothParents,
  BUJJI,
  childrenIn,
  circlesOf,
  decideDoubt,
  keepChildOut,
  saysOfAll,
  seeDoubts,
  seeNewcomers,
  seeWhoseChild,
  stepBack,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { found, NOT_FOUND, seeRecords, startAdmin, twoAdmins } from '../support/safety'
import { joins } from '../support/timelines'
import { asksWhoseChild } from '../support/world'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
/** Meera has said yes to the cousins' circle. Arjun and Suresh are in it. */
beforeEach(async () => {
  on = await twoCircles()
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
})
const sees = async ({ call }: Someone) => must(await childrenIn(call, on.cousins)).items.map(({ name }) => name)
const parentIs = async (by: Someone, childId = on.child.id) =>
  must(await circlesOf(by.call, childId)).items.find(({ circleId }) => circleId === on.cousins.id)?.parentIs
const asks = (by: Someone, who: Someone, childId = on.child.id) => askWhoseChild(by.call, childId, on.cousins, who)

it('two parents who have both said yes can’t read from it that somebody said no', async () => {
  const { meera, suresh, cousins } = on
  must(await asks(meera, suresh))
  await saysOfAll(suresh.call, false)
  await bothParents(on, [cousins])
  const afterNo = await parentIs(meera)

  on = await twoCircles()
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
  must(await asks(on.meera, on.suresh))
  await bothParents(on, [on.cousins])
  expect(afterNo).toBe(await parentIs(on.meera))
})

it('a child stays hidden after a no, also when the profile is removed and made anew', async () => {
  const { meera, arjun, suresh, cousins, child } = on
  must(await asks(meera, suresh))
  await saysOfAll(suresh.call, false)
  must(await removeChild(meera.call, child.id))
  const again = must(await send<Child>(meera.call, 'createChild', { circleId: cousins.id, ...BUJJI }))
  must(await allowChild(meera.call, again.id, cousins))
  must(await askParent(meera.call, again.id, arjun))
  must(await becomeParent(arjun.call, again.id, [cousins]))
  expect(await sees(suresh)).toEqual([])
})

it('one parent who asked and then stepped back leaves the other a way to be confirmed', async () => {
  const { world, meera, arjun, suresh, cousins, child } = on
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id))
  const more: Someone[] = [suresh]
  for (const name of ['Nila', 'Vikram', 'Devi', 'Kannan', 'Uma']) more.push(await relativeIn(world, cousins, name))
  // Meera isn't there for a while. Both say yes to it.
  must(await setRole(meera.call, cousins, arjun.id, 'core'))
  must(await leaveCircle(meera.call, cousins))
  for (const { call } of [arjun, meera]) must(await allowChild(call, child.id, cousins))
  expect(await parentIs(arjun)).toBe('to_ask')
  for (const one of more.slice(0, 5)) must(await asks(arjun, one))
  must(await stepBack(arjun.call, child.id))
  await joins(world, cousins, meera)
  must(await allowChild(meera.call, child.id, cousins))
  const answers = [await asks(meera, suresh), await asks(meera, more[5] ?? suresh)]
  let heard = 0
  for (const { call } of more) heard += must(await seeWhoseChild(call)).items.length
  expect({ answers, heard }).not.toMatchObject({ heard: 0 })
})

it('a parent reads that somebody new sees the child only once it is known, the same after a no', async () => {
  const { world, meera, suresh, cousins } = on
  await relativeIn(world, cousins, 'Nila')
  const isKnown = async () => must(await seeNewcomers(meera.call)).items.map(({ isChildKnown }) => isChildKnown)
  expect(await isKnown()).toEqual([false])
  must(await asks(meera, suresh))
  await saysOfAll(suresh.call, false)
  expect(await isKnown()).toEqual([false])
  const [doubt] = (await world.db.query<{ n: string }>('delete from child_doubt returning id as n')).rows
  expect(doubt).toBeDefined()
  must(await asks(meera, on.arjun))
  await saysOfAll(on.arjun.call, true)
  expect(await isKnown()).toEqual([true])
})

it('nobody else finds the child before it is known, and whoever is asked finds the nickname nowhere but in the question', async () => {
  const { meera, arjun, suresh, cousins } = on
  must(await asks(meera, suresh))
  const about = { circleId: cousins.id, forChildId: on.child.id }
  await send(meera.call, 'createPost', { circleIds: [cousins.id], text: 'Her first step', mediaIds: [], ...about })
  await on.world.settle()
  for (const { call } of [arjun, suresh]) {
    const all = await found(call, cousins)
    expect(all).not.toMatch(/Bujji|first step/u)
    expect(all).not.toContain(on.child.id)
  }
})

describe('an admin who is in that circle', () => {
  it('hears nothing of a doubt there and decides nothing, also once they have left', async () => {
    const { world, meera, arjun, suresh, cousins } = on
    const { first } = await twoAdmins(world)
    world.change({ admins: [first.id, arjun.id] })
    must(await startAdmin(arjun.call))
    must(await asks(meera, suresh))
    await saysOfAll(suresh.call, false)
    const before = world.email.sent.length
    await aWeekGoesBy(world)
    expect(world.email.sent.length).toBe(before + 1)
    const [doubt] = must(await seeDoubts(first.call)).items
    if (!doubt) throw new Error('There is no doubt')
    const knowsNothing = async () => {
      expect(must(await seeDoubts(arjun.call)).items).toEqual([])
      expect(await decideDoubt(arjun.call, doubt, 'open')).toEqual(NOT_FOUND)
      expect(await askWhoseDoubt(arjun.call, doubt.id)).toEqual(NOT_FOUND)
    }
    await knowsNothing()
    must(await leaveCircle(arjun.call, cousins))
    await knowsNothing()
    must(await decideDoubt(first.call, doubt, 'closed'))
    expect(JSON.stringify(must(await seeRecords(arjun.call)))).not.toContain(doubt.id)
  })
})

it('two parents who are both admins need only their two yeses, and no admin is asked', async () => {
  const { world, meera, arjun, suresh, cousins } = on
  world.change({ admins: [meera.id, arjun.id] })
  for (const { call } of [meera, arjun]) must(await startAdmin(call))
  await bothParents(on, [cousins])
  expect(await sees(suresh)).toEqual(['Bujji'])
  await aWeekGoesBy(world)
  expect((await world.db.query('select 1 from child_doubt')).rows).toEqual([])
})

describe('after seven days without a yes', () => {
  /** Everything that a parent, and an admin’s inbox, could tell a no from silence by. */
  const looksLike = async (answers: (who: Someone) => Promise<unknown>) => {
    on = await twoCircles()
    await asksWhoseChild(on.world)
    const { first } = await twoAdmins(on.world)
    must(await allowChild(on.meera.call, on.child.id, on.cousins))
    must(await asks(on.meera, on.suresh))
    const seen: unknown[] = []
    const look = async () => {
      const changes = JSON.stringify(
        must(await circlesOf(on.meera.call, on.child.id)).items.map(({ parentIs }) => parentIs),
      )
      seen.push([
        changes,
        await sees(on.arjun),
        must(await seeDoubts(first.call)).items.length,
        on.world.email.sent.length,
      ])
    }
    const before = on.world.email.sent.length
    await answers(on.suresh)
    await on.world.tick()
    await look()
    await aWeekGoesBy(on.world)
    await look()
    const [doubt] = must(await seeDoubts(first.call)).items
    if (!doubt) throw new Error('No admin was asked')
    const { somebodySaidNo } = doubt
    must(await decideDoubt(first.call, doubt, 'open'))
    await look()
    return { seen, somebodySaidNo, emails: on.world.email.sent.length - before }
  }

  it('an admin looks at it, at the same moment whether somebody said no or nobody answered', async () => {
    const silent = await looksLike(() => Promise.resolve())
    const no = await looksLike((who) => saysOfAll(who.call, false))
    expect(no.seen).toEqual(silent.seen)
    expect([silent.somebodySaidNo, no.somebodySaidNo]).toEqual([false, true])
    expect(silent).toMatchObject({
      emails: 2,
      seen: [
        ['["asked"]', [], 0, expect.any(Number)],
        ['["asked"]', [], 1, expect.any(Number)],
        ['["known"]', ['Bujji'], 1, expect.any(Number)],
      ],
    })
  })

  it('a yes still opens it when nobody said no, and then there is nothing to decide', async () => {
    const { first } = await twoAdmins(on.world)
    must(await asks(on.meera, on.suresh))
    await aWeekGoesBy(on.world)
    expect(must(await seeDoubts(first.call)).items).toHaveLength(1)
    await saysOfAll(on.suresh.call, true)
    expect(await sees(on.arjun)).toEqual(['Bujji'])
    expect(must(await seeDoubts(first.call)).items).toEqual([])
  })

  it('nobody is asked about a child who was confirmed, taken out or removed', async () => {
    const { first } = await twoAdmins(on.world)
    must(await asks(on.meera, on.suresh))
    must(await keepChildOut(on.meera.call, on.child.id, on.cousins))
    await aWeekGoesBy(on.world)
    expect(must(await seeDoubts(first.call)).items).toEqual([])
    must(await removeChild(on.meera.call, on.child.id))
    await on.world.tick()
    expect(must(await seeDoubts(first.call)).items).toEqual([])
  })
})

it('a new profile after a no stays hidden also when somebody else says yes, and an admin reads of both', async () => {
  const { world, meera, arjun, suresh, cousins, child } = on
  const { first } = await twoAdmins(world)
  must(await asks(meera, suresh))
  await saysOfAll(suresh.call, false)
  must(await removeChild(meera.call, child.id))
  const again = must(await send<Child>(meera.call, 'createChild', { circleId: cousins.id, ...BUJJI }))
  must(await allowChild(meera.call, again.id, cousins))
  must(await asks(meera, arjun, again.id))
  await saysOfAll(arjun.call, true)
  expect(await sees(suresh)).toEqual([])
  expect(await parentIs(meera, again.id)).toBe('asked')
  await aWeekGoesBy(world)
  const doubts = must(await seeDoubts(first.call)).items
  expect(doubts.map(({ somebodySaidNo }) => somebodySaidNo)).toEqual([true, true])
  const its = doubts.find(({ isGone }) => !isGone)
  if (!its) throw new Error('There is no doubt about the new one')
  must(await decideDoubt(first.call, its, 'open'))
  expect(await sees(suresh)).toEqual(['Bujji'])
})

it('a new profile with two parents looks the same after a no as after no answer', async () => {
  const again = async (answers: () => Promise<unknown>) => {
    must(await asks(on.meera, on.suresh))
    await answers()
    must(await removeChild(on.meera.call, on.child.id))
    const child = must(await send<Child>(on.meera.call, 'createChild', { circleId: on.cousins.id, ...BUJJI }))
    must(await allowChild(on.meera.call, child.id, on.cousins))
    must(await askParent(on.meera.call, child.id, on.arjun))
    must(await becomeParent(on.arjun.call, child.id, [on.cousins]))
    return parentIs(on.meera, child.id)
  }
  expect(await again(() => saysOfAll(on.suresh.call, false))).toBe('to_ask')
  on = await twoCircles()
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
  expect(await again(() => Promise.resolve())).toBe('to_ask')
})

it('once the parent who asked is gone, the question is about the other, and an answer about the first finds nothing', async () => {
  const { meera, arjun, suresh, cousins, child } = on
  must(await asks(meera, suresh))
  const [about] = must(await seeWhoseChild(suresh.call)).items
  await bothParents(on, [cousins])
  must(await stepBack(meera.call, child.id))
  const [now] = must(await seeWhoseChild(suresh.call)).items
  expect(now?.askedBy.personId).toBe(arjun.id)
  expect(await answerWhoseChild(suresh.call, about?.id ?? '', false)).toEqual(NOT_FOUND)
  await saysOfAll(suresh.call, true)
  expect(await sees(suresh)).toEqual(['Bujji'])
})
