import type { PersonId } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createSomebodyNew } from '../../web/src/flows/somebody-new'
import { PASSWORD, send, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import { linkToPlace } from '../support/confirming'
import { joins } from '../support/invitations'
import { allowChild, childrenIn, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'

/** Arjun sent the link, so Meera is asked who it is whatever she says about the child. Only half of her yes arrives. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

let on: TwoCircles
let paati: Someone
let between: () => Promise<unknown>
let isCut: boolean
beforeEach(async () => {
  on = await twoCircles()
  const { world, meera, arjun, cousins, child } = on
  must(await setRole(meera.call, cousins, arjun.id, 'core'))
  const kamala = { circleId: cousins.id, name: 'Kamala', callName: 'Paati', language: 'ta-IN' }
  const { id: place } = must(await send<{ id: PersonId }>(meera.call, 'addMember', kamala))
  must(await allowChild(meera.call, child.id, cousins))
  const call = world.browser()
  const token = await linkToPlace(arjun.call, cousins, place)
  paati = { call, id: must(await joins(call, token, { email: 'paati@example.com', password: PASSWORD })).id }
  await world.settle()
  isCut = true
  between = () => Promise.resolve()
})

const seesTheChild = async () => {
  const seen = await childrenIn(paati.call, on.cousins)
  return seen.ok && seen.data.items.length > 0
}

async function halfAYes() {
  const call = (async (...asked: Parameters<Call>) => {
    if (asked[0] === 'changeRelationship') {
      await between()
      if (isCut) return { ok: false, error: 'offline' }
    }
    return on.meera.call(...asked)
  }) as Call
  const flow = createSomebodyNew(call, on.cousins.id)
  await flow.open()
  const page = () => {
    const now = flow.now()
    if (now.show !== 'ready') throw new Error(`It shows ${now.show}`)
    return now.data
  }
  const key = page().cards[0]?.key ?? ''
  expect(page().cards).toMatchObject([{ isKept: true, children: [{ name: 'Bujji' }] }])
  await flow.answer(key, 'yes')
  return { flow, key, page }
}

it('never leaves a parent believing that nothing arrived while the child is shown, and no card says so', async () => {
  const { page } = await halfAYes()
  const { cards, trouble } = page()
  const isTold = trouble === null || cards.some(({ children }) => children.length > 0)
  expect({ isShown: await seesTheChild(), isTold }).not.toEqual({ isShown: true, isTold: false })
})

it('"not them" after half a yes closes the child again', async () => {
  const { flow, key, page } = await halfAYes()
  isCut = false
  expect(await flow.answer(key, 'not_them')).toBe(true)
  expect([page().cards, await seesTheChild()]).toEqual([[], false])
})

it('never says that somebody sees the child who was taken out between the two halves', async () => {
  between = () => send(on.meera.call, 'removeMember', { circleId: on.cousins.id, personId: paati.id })
  isCut = false
  const { page } = await halfAYes()
  expect(await seesTheChild()).toBe(false)
  expect(page().cards).toEqual([])
  expect(page().did?.is).not.toBe('yes')
})
