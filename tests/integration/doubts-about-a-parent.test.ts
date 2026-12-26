import { beforeEach, describe, expect, it, vi } from 'vitest'
import { relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { removeChild } from '../support/children'
import {
  allowChild,
  aWeekGoesBy,
  askWhoseChild,
  askWhoseDoubt,
  childrenIn,
  circlesOf,
  decideDoubt,
  letsAllSee,
  saysOfAll,
  seeDoubts,
  seeWhoseChild,
  twoCircles,
} from '../support/parents'
import type { Doubt, TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { NOT_FOUND, seeRecords, twoAdmins } from '../support/safety'
import { seePost, writes } from '../support/timelines'
import { asksWhoseChild } from '../support/world'

/** SPEC 30.26: somebody said that it isn't their child. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
let admins: Awaited<ReturnType<typeof twoAdmins>>
beforeEach(async () => {
  on = await twoCircles()
  await asksWhoseChild(on.world)
  admins = await twoAdmins(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
})
const admin = () => admins.first
const says = async (who: Someone, isTheirs: boolean) => {
  must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, who))
  await saysOfAll(who.call, isTheirs)
  await on.world.settle()
}
/** They say no, and a week goes by, so that an admin hears of it. */
const saysNo = async (who: Someone) => {
  await says(who, false)
  await aWeekGoesBy(on.world)
}
const doubts = async (who = admin()) => must(await seeDoubts(who.call)).items
const only = async (): Promise<Doubt> => {
  const [one, ...more] = await doubts()
  if (!one || more.length > 0) throw new Error('Expected one doubt')
  return one
}
const isSeen = async () => must(await childrenIn(on.suresh.call, on.cousins)).items.length > 0

describe('a no', () => {
  it('waits for an admin, who reads only that there is a doubt', async () => {
    const before = on.world.email.sent.length
    await says(on.suresh, false)
    // As if nobody had answered. Whoever looked sooner would only ever do so after a no.
    expect(await doubts()).toEqual([])
    expect(on.world.email.sent.length).toBe(before)
    await aWeekGoesBy(on.world)
    expect(on.world.email.sent.length).toBe(before + 2)
    const doubt = await only()
    expect(doubt).toEqual({
      id: expect.any(String) as string,
      openedAt: expect.any(String) as string,
      ...{ decision: 'waiting', isShown: false, isGone: false, somebodySaidNo: true, mayDecide: true, version: 1 },
    })
    expect(JSON.stringify(doubt)).not.toMatch(/Bujji|Meera|Suresh/)
    for (const { call } of [on.meera, on.suresh]) expect(await seeDoubts(call)).toEqual(NOT_FOUND)
  })

  it('is no doubt when everybody says yes', async () => {
    await says(on.suresh, true)
    expect(await doubts()).toEqual([])
  })

  it('ends with an admin who is sure, and everybody there sees the child', async () => {
    const post = await writes(on.meera.call, 'Her first step', [on.cousins], { forChildId: on.child.id })
    await saysNo(on.suresh)
    must(await decideDoubt(admin().call, await only(), 'open'))
    expect(await isSeen()).toBe(true)
    expect(await seePost(on.suresh.call, post)).toMatchObject({ ok: true })
    expect(await only()).toMatchObject({ decision: 'open', isShown: true })
  })

  it('stays when an admin agrees, whoever says yes afterwards', async () => {
    await saysNo(on.suresh)
    must(await decideDoubt(admin().call, await only(), 'closed'))
    await says(on.arjun, true)
    expect(await isSeen()).toBe(false)
    expect((await circlesOf(on.meera.call, on.child.id)).ok).toBe(true)
  })

  it('takes nothing away from a child who was seen there already, until an admin says so', async () => {
    await says(on.arjun, true)
    const post = await writes(on.meera.call, 'Her first step', [on.cousins], { forChildId: on.child.id })
    await says(on.suresh, false)
    expect(await isSeen()).toBe(true)
    expect(await only()).toMatchObject({ isShown: true, decision: 'waiting' })
    must(await decideDoubt(admin().call, await only(), 'closed'))
    expect(await isSeen()).toBe(false)
    expect(await seePost(on.suresh.call, post)).toEqual(NOT_FOUND)
    expect(await seePost(on.meera.call, post)).toMatchObject({ ok: true })
  })
})

describe('an admin', () => {
  it('reads whose it is only with a reason, and all of it is written down', async () => {
    await saysNo(on.suresh)
    const { id } = await only()
    const { people } = must(await askWhoseDoubt(admin().call, id))
    expect(people.map(({ as, name }) => [as, name])).toEqual([
      ['says_parent', 'Meera'],
      ['said_no', 'Suresh'],
    ])
    must(await decideDoubt(admin().call, await only(), 'closed'))
    const did = must(await seeRecords(admins.second.call)).items.map(({ did }) => did)
    expect(did).toEqual(expect.arrayContaining(['asked_who', 'kept_closed']))
  })

  it('decides about nothing that they answered, and hears of no doubt about themselves', async () => {
    const { world, cousins, child, meera } = on
    await saysNo(on.suresh)
    world.change({ admins: [on.suresh.id, meera.id, admin().id] })
    const starts = async (who: Someone) =>
      must(await who.call('startAdmin' as never, { proof: { password: 'coffee-before-dawn' } } as never))
    await starts(on.suresh)
    await starts(meera)
    const seen = await only()
    for (const who of [on.suresh, meera]) {
      expect(await decideDoubt(who.call, seen, 'open')).toEqual(NOT_FOUND)
      expect(await doubts(who)).toEqual([])
      expect(await askWhoseDoubt(who.call, seen.id)).toEqual(NOT_FOUND)
    }
    expect(must(await circlesOf(meera.call, child.id)).items.map(({ circleId }) => circleId)).toEqual([cousins.id])
  })

  it('looks again when somebody else has said no meanwhile', async () => {
    await saysNo(on.suresh)
    const seen = await only()
    const nila = await relativeIn(on.world, on.cousins, 'Nila')
    await letsAllSee(on.meera.call, on.child.id)
    await says(nila, false)
    expect(await decideDoubt(admin().call, seen, 'open')).toEqual({ ok: false, error: 'look_again' })
    must(await decideDoubt(admin().call, await only(), 'open'))
  })

  it('still finds the doubt when the profile is removed, and nobody is asked any more', async () => {
    await saysNo(on.suresh)
    must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.arjun))
    must(await removeChild(on.meera.call, on.child.id))
    expect(must(await seeWhoseChild(on.arjun.call)).items).toEqual([])
    expect(await only()).toMatchObject({ isGone: true, isShown: false })
    expect(must(await askWhoseDoubt(admin().call, (await only()).id)).people).toHaveLength(2)
    expect(await decideDoubt(admin().call, await only(), 'open')).toMatchObject({ ok: true })
  })
})
