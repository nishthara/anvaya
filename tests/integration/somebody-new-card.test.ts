import type { PersonId } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { createSomebodyNew } from '../../web/src/flows/somebody-new'
import type { Call } from '../../web/src/api/client'
import { PASSWORD, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { linkToPlace } from '../support/confirming'
import { joins } from '../support/invitations'
import { allowChild, childrenIn, seeNewcomers, twoCircles } from '../support/parents'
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
  expect(cards()).toMatchObject([{ name: 'Paati', isKept: true, children: [{ name: 'Kuttima' }] }])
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
