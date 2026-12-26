import type { PersonId } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { createSomebodyNew } from '../../web/src/flows/somebody-new'
import type { Call } from '../../web/src/api/client'
import { PASSWORD, send, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import { linkToPlace } from '../support/confirming'
import { joins } from '../support/invitations'
import {
  allowChild,
  askParent,
  becomeParent,
  childrenIn,
  letsAllSee,
  seeNewcomers,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'

/** The card for somebody new, against the real backend: Meera said yes to the circle, and then Paati's place was taken. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

let on: TwoCircles
let paati: Someone
beforeEach(async () => {
  on = await twoCircles()
  const kamala = { circleId: on.cousins.id, name: 'Kamala', callName: 'Paati', language: 'ta-IN' }
  const { id: place } = must(await send<{ id: PersonId }>(on.meera.call, 'addMember', kamala))
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
  const call = on.world.browser()
  const token = await linkToPlace(on.meera.call, on.cousins, place)
  paati = { call, id: must(await joins(call, token, { email: 'paati@example.com', password: PASSWORD })).id }
  await on.world.settle()
})

const seesTheChild = async () => must(await childrenIn(paati.call, on.cousins)).items.length === 1

async function meerasCard(call: Call = on.meera.call) {
  const flow = createSomebodyNew(call, on.cousins.id)
  await flow.open()
  const cards = () => {
    const now = flow.now()
    return now.show === 'ready' ? now.data.cards : null
  }
  return { flow, cards, key: cards()?.[0]?.key ?? '' }
}

it('asks everything on one card, and "not yet" never shows the child, not even for a moment', async () => {
  const seen: boolean[] = []
  const watched = (async (...asked: Parameters<Call>) => {
    const done = await on.meera.call(...asked)
    seen.push(await seesTheChild())
    return done
  }) as Call
  const { flow, cards, key } = await meerasCard(watched)
  expect(cards()).toMatchObject([{ name: 'Paati', isKept: true, children: [{ name: 'Bujji' }] }])
  expect(await flow.answer(key, 'only_them')).toBe(true)
  expect(cards()).toEqual([])
  expect(seen.length).toBeGreaterThan(3)
  expect(new Set(seen)).toEqual(new Set([false]))
  expect(must(await seeNewcomers(on.meera.call)).items).toMatchObject([{ isLater: true, isUnconfirmed: false }])
})

it('lets them see the child with one yes', async () => {
  const { flow, cards, key } = await meerasCard()
  expect(await flow.answer(key, 'yes')).toBe(true)
  expect([cards(), await seesTheChild()]).toEqual([[], true])
})

it('"that isn’t them" is one answer, and nobody asks again', async () => {
  const { flow, cards, key } = await meerasCard()
  expect(await flow.answer(key, 'not_them')).toBe(true)
  expect([cards(), await seesTheChild()]).toEqual([[], false])
})

const withoutTheSecondHalf = (isCut: () => boolean) =>
  (async (...asked: Parameters<Call>) =>
    isCut() && asked[0] === 'changeRelationship' ? { ok: false, error: 'offline' } : on.meera.call(...asked)) as Call

it('still names the child when only half of a yes arrived and it waits for the other parent, and "not yet" closes it', async () => {
  const { meera, arjun, cousins, child } = on
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id, [cousins]))
  must(await send(meera.call, 'removeMember', { circleId: cousins.id, personId: paati.id }))
  const kamala = { circleId: cousins.id, name: 'Kamala', callName: 'Paati', language: 'ta-IN' }
  const { id: place } = must(await send<{ id: PersonId }>(meera.call, 'addMember', kamala))
  const token = await linkToPlace(meera.call, cousins, place)
  const call = on.world.browser()
  paati = { call, id: must(await joins(call, token, { email: 'kamala@example.com', password: PASSWORD })).id }
  await on.world.settle()
  let isCut = true
  const { flow, cards, key } = await meerasCard(withoutTheSecondHalf(() => isCut))
  expect(await flow.answer(key, 'yes')).toBe(false)
  expect(must(await seeNewcomers(meera.call)).items).toMatchObject([{ saidYes: true, isUnconfirmed: true }])
  expect(cards()).toMatchObject([{ isKept: true, children: [{ name: 'Bujji' }] }])
  isCut = false
  expect(await flow.answer(key, 'only_them')).toBe(true)
  await letsAllSee(arjun.call, child.id)
  expect([cards(), await seesTheChild()]).toEqual([[], false])
})

it('never says that a yes went wrong when its half about the child arrived, they see it, and nothing is left to ask', async () => {
  const { flow, cards, key } = await meerasCard(withoutTheSecondHalf(() => true))
  expect(await flow.answer(key, 'yes')).toBe(true)
  expect([await seesTheChild(), cards()]).toEqual([true, []])
  expect(flow.now()).toMatchObject({ data: { trouble: null, did: { is: 'sent' } } })
})

it('asks only who it is when somebody else sent the link, and "not them" takes the child away again', async () => {
  const { meera, arjun, cousins } = on
  must(await setRole(meera.call, cousins, arjun.id, 'core'))
  const thatha = { circleId: cousins.id, name: 'Raghavan', callName: 'Thatha', language: 'ta-IN' }
  const { id: place } = must(await send<{ id: PersonId }>(arjun.call, 'addMember', thatha))
  const token = await linkToPlace(arjun.call, cousins, place)
  const call = on.world.browser()
  const { id } = must(await joins(call, token, { email: 'thatha@example.com', password: PASSWORD }))
  await on.world.settle()
  let isCut = true
  const { flow, cards } = await meerasCard(withoutTheSecondHalf(() => isCut))
  const his = () => cards()?.find(({ personId }) => personId === id)
  const sees = async () => must(await childrenIn(call, cousins)).items.length === 1
  expect([his(), await sees()]).toMatchObject([{ isKept: true, children: [{ name: 'Bujji' }] }, false])
  expect(await flow.answer(his()?.key ?? '', 'yes')).toBe(true)
  expect(flow.now()).toMatchObject({ data: { trouble: null, did: { is: 'sent' } } })
  // The yes to the child counts already. What is left asks only who it is.
  expect([his(), await sees()]).toMatchObject([{ isKept: true, children: [] }, true])
  isCut = false
  expect(await flow.answer(his()?.key ?? '', 'not_them')).toBe(true)
  expect([his(), await sees()]).toEqual([undefined, false])
})
