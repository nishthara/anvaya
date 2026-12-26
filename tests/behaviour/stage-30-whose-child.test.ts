import { beforeEach, expect, it, vi } from 'vitest'
import { leaveCircle } from '../support/circles'
import { asks } from '../support/gatherings'
import {
  allowChild,
  aWeekGoesBy,
  askWhoseChild,
  bothParents,
  childrenIn,
  circlesOf,
  decideDoubt,
  letsAllSee,
  saysOfAll,
  seeDoubts,
  seeWhoseChild,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { NOT_FOUND, twoAdmins } from '../support/safety'
import { seePost, writes } from '../support/timelines'
import { asksWhoseChild } from '../support/world'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
beforeEach(async () => {
  on = await twoCircles()
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
})
const seenBySuresh = async () => must(await childrenIn(on.suresh.call, on.cousins)).items.map(({ name }) => name)
const asksSuresh = async () => must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.suresh))

it('30.23 Until somebody has said whose child it is, only the parents see the child in a circle, and all that was made for them. Whoever has no account can still open what they were asked by link.', async () => {
  const { world, meera, suresh, cousins, child } = on
  const post = await writes(meera.call, 'Her first step', [cousins], { forChildId: child.id })
  expect(await seenBySuresh()).toEqual([])
  expect(await seePost(suresh.call, post)).toEqual(NOT_FOUND)
  expect(await seePost(meera.call, post)).toMatchObject({ ok: true })
  const about = { circleId: cousins.id, name: 'Kamala', callName: 'Paati', language: 'ta-IN' }
  const paati = must(await meera.call('addMember', about as never))
  await letsAllSee(meera.call, child.id)
  const more = { forChildId: child.id, withoutJoining: true }
  const { linkUrl } = must(await asks(meera.call, cousins, paati, 'What did you play?', more))
  expect(await world.browser(linkUrl)('seeQuestion', {})).toMatchObject({ ok: true })
  await asksSuresh()
  await saysOfAll(suresh.call, true)
  expect(await seenBySuresh()).toEqual(['Bujji'])
  expect(await seePost(suresh.call, post)).toMatchObject({ ok: true })
})

it('30.24 Where both parents are, and both have said yes, nobody else has to be asked, unless somebody was asked there first. It stays so when one of them leaves and says yes again.', async () => {
  expect(await seenBySuresh()).toEqual([])
  await bothParents(on, [on.cousins])
  expect(await seenBySuresh()).toEqual(['Bujji'])
  must(await leaveCircle(on.arjun.call, on.cousins))
  must(await allowChild(on.arjun.call, on.child.id, on.cousins))
  expect(await seenBySuresh()).toEqual(['Bujji'])
})

it('30.25 Whoever is asked reads the nickname and answers once. A parent sees only whom they asked, and never that somebody said no.', async () => {
  await asksSuresh()
  expect(must(await seeWhoseChild(on.suresh.call)).items).toMatchObject([{ child: 'Bujji' }])
  const before = must(await circlesOf(on.meera.call, on.child.id))
  expect(before.items).toMatchObject([{ parentIs: 'asked', asked: [{ name: 'Suresh' }] }])
  await saysOfAll(on.suresh.call, false)
  expect(must(await seeWhoseChild(on.suresh.call)).items).toEqual([])
  expect(must(await circlesOf(on.meera.call, on.child.id))).toEqual(before)
})

it('30.26 After a no the child stays hidden there until an admin has decided, whoever says yes. A child whom others saw already stays until then. Seven days after the first question an admin looks, whether somebody said no or nobody answered.', async () => {
  const { first } = await twoAdmins(on.world)
  const decides = async (decision: 'open' | 'closed') => {
    const [doubt] = must(await seeDoubts(first.call)).items
    if (!doubt) throw new Error('There is no doubt')
    must(await decideDoubt(first.call, doubt, decision))
  }
  await asksSuresh()
  await saysOfAll(on.suresh.call, false)
  must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.arjun))
  await saysOfAll(on.arjun.call, true)
  expect(await seenBySuresh()).toEqual([])
  await aWeekGoesBy(on.world)
  await decides('open')
  expect(await seenBySuresh()).toEqual(['Bujji'])
  await decides('closed')
  expect(await seenBySuresh()).toEqual([])
})
