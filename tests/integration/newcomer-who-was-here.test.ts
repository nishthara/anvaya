import type { PersonId } from '@anvaya/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { leaveCircle, newPerson, PASSWORD, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { linkToPlace, saysIsThem } from '../support/confirming'
import { asks, handOver } from '../support/gatherings'
import { accepts, joins } from '../support/invitations'
import { sendLetter } from '../support/letters'
import {
  allowChild,
  askParent,
  becomeParent,
  childrenIn,
  keepFromNewcomer,
  letNewcomerSee,
  seeNewcomers,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { seePost, writes } from '../support/timelines'

/** SPEC 30.22: somebody without an account counts from when they were added, and "Yes, that's them" opens nothing more. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
const EMPTY = { items: [], next: null }

let on: TwoCircles
beforeEach(async () => {
  on = await twoCircles()
})

const isAdded = async () => {
  const { id: circleId } = on.cousins
  const kamala = { circleId, name: 'Kamala', callName: 'Paati', language: 'ta-IN' }
  return must(await send<{ id: PersonId }>(on.meera.call, 'addMember', kamala)).id
}
const saysYes = async () => must(await allowChild(on.meera.call, on.child.id, on.cousins))
const posts = () => writes(on.meera.call, 'Her first step', [on.cousins], { forChildId: on.child.id })
const sees = async ({ call }: Pick<Someone, 'call'>, post: string) => ({
  child: must(await childrenIn(call, on.cousins)).items.length === 1,
  post: (await seePost(call, post)).ok,
})
const both = (is: boolean) => ({ child: is, post: is })

const withANewAccount = async (place: PersonId): Promise<Someone> => {
  const call = on.world.browser()
  const token = await linkToPlace(on.meera.call, on.cousins, place)
  return { call, id: must(await joins(call, token, { email: 'paati@example.com', password: PASSWORD })).id }
}
const withAnOldOne = async (place: PersonId): Promise<Someone> => {
  const paati = await newPerson(on.world, 'Kamala')
  must(await accepts(paati.call, await linkToPlace(on.meera.call, on.cousins, place)))
  return paati
}

describe.each([
  ['a new account', withANewAccount],
  ['an account they had', withAnOldOne],
])('who joins with %s', (_with, joinsAs) => {
  it('added before the yes: they see the child once the parent has said that it is them', async () => {
    const place = await isAdded()
    await saysYes()
    const post = await posts()
    const paati = await joinsAs(place)
    await on.world.settle()
    expect(await sees(paati, post)).toEqual(both(false))
    expect(must(await seeNewcomers(on.meera.call)).items).toMatchObject([{ isUnconfirmed: true }])
    must(await saysIsThem(on.meera.call, on.cousins, paati.id, true))
    expect(await sees(paati, post)).toEqual(both(true))
    expect(must(await seeNewcomers(on.meera.call))).toEqual(EMPTY)
  })

  it('added before the yes, and "not now" was said first: that it is them brings no yes back', async () => {
    const place = await isAdded()
    await saysYes()
    const post = await posts()
    const paati = await joinsAs(place)
    await on.world.settle()
    const { id = '' } = must(await seeNewcomers(on.meera.call)).items[0] ?? {}
    must(await keepFromNewcomer(on.meera.call, on.child.id, id))
    must(await saysIsThem(on.meera.call, on.cousins, paati.id, true))
    expect(await sees(paati, post)).toEqual(both(false))
    expect(must(await seeNewcomers(on.meera.call)).items).toMatchObject([{ isLater: true, isUnconfirmed: false }])
  })

  it('added after the yes: that it is them opens nothing, and the parent is still asked', async () => {
    await saysYes()
    const place = await isAdded()
    const post = await posts()
    const paati = await joinsAs(place)
    await on.world.settle()
    must(await saysIsThem(on.meera.call, on.cousins, paati.id, true))
    expect(await sees(paati, post)).toEqual(both(false))
    const [asked] = must(await seeNewcomers(on.meera.call)).items
    expect(asked).toMatchObject({ isUnconfirmed: false, person: { personId: paati.id } })
    must(await letNewcomerSee(on.meera.call, on.child.id, asked?.id ?? ''))
    expect(await sees(paati, post)).toEqual(both(true))
  })
})

it('somebody else’s "Yes, that’s them" opens nothing, and "Not them" from a parent closes it again', async () => {
  const { meera, arjun, suresh, cousins, child } = on
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id))
  const place = await isAdded()
  await saysYes()
  must(await allowChild(arjun.call, child.id, cousins))
  const post = await posts()
  const paati = await withANewAccount(place)
  await on.world.settle()
  for (const { call } of [suresh, meera]) must(await saysIsThem(call, cousins, paati.id, true))
  expect(await sees(paati, post)).toEqual(both(false))
  must(await saysIsThem(arjun.call, cousins, paati.id, true))
  expect(await sees(paati, post)).toEqual(both(true))
  for (const isThem of [false, true]) {
    must(await saysIsThem(meera.call, cousins, paati.id, isThem))
    expect(await sees(paati, post)).toEqual(both(false))
  }
  expect(must(await seeNewcomers(meera.call)).items).toMatchObject([{ isLater: true }])
})

it('"Not them" isn’t lifted by the parent who said it going away, only by a yes to exactly this time that they came', async () => {
  const { meera, arjun, cousins, child } = on
  must(await askParent(meera.call, child.id, arjun))
  must(await becomeParent(arjun.call, child.id))
  const place = await isAdded()
  await saysYes()
  must(await allowChild(arjun.call, child.id, cousins))
  const paati = await withANewAccount(place)
  const listed = async () => (await sees(paati, crypto.randomUUID())).child
  must(await saysIsThem(arjun.call, cousins, paati.id, false))
  expect(must(await seeNewcomers(arjun.call)).items).toMatchObject([{ isLater: true }])
  must(await leaveCircle(arjun.call, cousins))
  must(await allowChild(arjun.call, child.id, cousins))
  expect(await listed()).toBe(false)
  const [asked] = must(await seeNewcomers(meera.call)).items
  expect(asked).toMatchObject({ saidYes: false, isUnconfirmed: true })
  must(await letNewcomerSee(meera.call, child.id, asked?.id ?? ''))
  expect(await listed()).toBe(true)
})

it('"Not them" about somebody added after the yes is an answer too, so nobody asks again', async () => {
  await saysYes()
  const paati = await withANewAccount(await isAdded())
  must(await saysIsThem(on.meera.call, on.cousins, paati.id, false))
  expect(must(await seeNewcomers(on.meera.call)).items).toMatchObject([{ saidYes: false, isLater: true }])
})

it('nothing for the child goes to somebody added after the yes until then, also not by a private link', async () => {
  const { meera, cousins, child, world } = on
  await saysYes()
  const place = await isAdded()
  const about = { forChildId: child.id, withoutJoining: true }
  const asksPaati = () => asks(meera.call, cousins, { id: place }, 'Which song was it?', about)
  const writesTo = () =>
    sendLetter(meera.call, cousins, { to: { personId: place }, text: 'From her', forChildId: child.id })
  const NOT_YET = { ok: false, error: 'child_not_allowed_here' }
  expect(await asksPaati()).toEqual(NOT_YET)
  expect(await writesTo()).toEqual(NOT_YET)
  const { thread } = must(await asks(meera.call, cousins, on.suresh, 'Which game was it?', { forChildId: child.id }))
  expect(await handOver(meera.call, thread.id, { id: place })).toEqual(NOT_YET)
  const [asked] = must(await seeNewcomers(meera.call)).items
  must(await letNewcomerSee(meera.call, child.id, asked?.id ?? ''))
  must(await writesTo())
  const { linkUrl } = must(await asksPaati())
  await world.settle()
  expect((await world.browser(linkUrl)('seeQuestion', {})).ok).toBe(true)
})
