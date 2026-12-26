import type { Call } from '../../web/src/api/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { leaveCircle, relativeIn, send, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { linkToPlace } from '../support/confirming'
import { removeChild } from '../support/children'
import { asks } from '../support/gatherings'
import { accepts } from '../support/invitations'
import {
  allowChild,
  askWhoseChild,
  becomeParent,
  askParent,
  childrenIn,
  circlesOf,
  bothParents,
  letsAllSee,
  saysOfAll,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { NOT_FOUND } from '../support/safety'
import { seePost, seesIn, writes } from '../support/timelines'
import { asksWhoseChild } from '../support/world'

/** SPEC 30.23 and 30.24: where two parents are enough, and where nobody can be asked. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

const inviteHere = (call: Call, { id: circleId }: Pick<TwoCircles['circle'], 'id'>, name: string) =>
  send<{ linkUrl: string | null }>(call, 'invite', {
    circleId,
    who: { kind: 'new', name, callName: name, language: 'en-IN' },
  })
const tokenIn = (url: string | null) => /\/join#([\w-]+)$/.exec(url ?? '')?.[1] ?? ''

let on: TwoCircles
/** Meera has said yes to the cousins' circle. Arjun and Suresh are in it. */
beforeEach(async () => {
  on = await twoCircles()
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
})

const namesFor = async ({ call }: Someone, circle = on.cousins) =>
  must(await childrenIn(call, circle)).items.map(({ name }) => name)
const placeIn = async (circle = on.cousins) =>
  must(await circlesOf(on.meera.call, on.child.id)).items.find(({ circleId }) => circleId === circle.id)
const asksSuresh = async () => must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.suresh))
const forHer = () => ({ forChildId: on.child.id })

describe('a child with two parents', () => {
  /** Arjun is the other parent, and has said yes to a circle that he has left. */
  const saysYesFromOutside = async () => {
    const { meera, arjun, cousins, child } = on
    must(await askParent(meera.call, child.id, arjun))
    must(await leaveCircle(arjun.call, cousins))
    must(await becomeParent(arjun.call, child.id, [cousins]))
  }

  it('is seen by everybody once both have said yes to a circle where both are, and nobody is asked', async () => {
    const { world, meera, arjun, suresh, cousins, child } = on
    must(await askParent(meera.call, child.id, arjun))
    expect(await namesFor(suresh)).toEqual([])
    must(await becomeParent(arjun.call, child.id, [cousins]))
    await world.settle()
    expect(await placeIn()).toMatchObject({ parentIs: 'known', asked: [] })
    expect(await namesFor(suresh)).toEqual(['Bujji'])
    // Whoever leaves takes their yes along. Once they say it again, nobody has to be asked, though only one is there.
    must(await leaveCircle(arjun.call, cousins))
    expect(await namesFor(suresh)).toEqual([])
    must(await allowChild(arjun.call, child.id, cousins))
    expect(await namesFor(suresh)).toEqual(['Bujji'])
  })

  it('isn’t confirmed by one who isn’t there, until they come back', async () => {
    const { meera, arjun, suresh, cousins } = on
    await saysYesFromOutside()
    expect(await placeIn()).toMatchObject({ parentIs: 'to_ask' })
    expect(await namesFor(suresh)).toEqual([])
    const invited = must(await inviteHere(meera.call, cousins, 'Arjun'))
    must(await accepts(arjun.call, tokenIn(invited.linkUrl)))
    expect(await placeIn()).toMatchObject({ parentIs: 'known' })
    expect(await namesFor(suresh)).toEqual(['Bujji'])
  })

  it('is confirmed as well when they come into a place that was kept for them', async () => {
    const { meera, arjun, suresh, cousins } = on
    await saysYesFromOutside()
    const about = { circleId: cousins.id, name: 'Arjun', callName: 'Kanna', language: 'en-IN' }
    const kept = must(await meera.call('addMember', about as never))
    must(await accepts(arjun.call, await linkToPlace(meera.call, cousins, kept.id)))
    expect(await namesFor(suresh)).toEqual(['Bujji'])
  })

  it('is confirmed by somebody else where the other parent isn’t', async () => {
    await saysYesFromOutside()
    await asksSuresh()
    await saysOfAll(on.suresh.call, true)
    expect(await namesFor(on.suresh)).toEqual(['Bujji'])
  })

  it('stays hidden after a no, whatever the other parent says', async () => {
    await asksSuresh()
    await saysOfAll(on.suresh.call, false)
    await bothParents(on, [on.cousins])
    expect(await namesFor(on.suresh)).toEqual([])
    expect(await placeIn()).toMatchObject({ parentIs: 'asked' })
  })
})

describe('a circle of elders without an account', () => {
  it('needs nobody to say it: a question in the child’s name opens by link, also once somebody with an account is there', async () => {
    const { world, meera, child } = on
    const ours = must(await startAlone(meera.call, 'Us and the elders'))
    const about = { circleId: ours.id, name: 'Kamala', callName: 'Paati', language: 'ta-IN' }
    const paati = must(await meera.call('addMember', about as never))
    must(await allowChild(meera.call, child.id, ours))
    expect(await placeIn(ours)).toMatchObject({ parentIs: 'nobody_to_ask' })
    const more = { ...forHer(), withoutJoining: true }
    const { thread, linkUrl } = must(await asks(meera.call, ours, paati, 'What did you play?', more))
    const opens = () => world.browser(linkUrl)('seeQuestion', {})
    expect(await opens()).toMatchObject({ data: { question: 'What did you play?' } })
    const nila = await relativeIn(world, ours, 'Nila')
    await letsAllSee(meera.call, child.id)
    expect(await placeIn(ours)).toMatchObject({ parentIs: 'to_ask' })
    expect(await namesFor(nila, ours)).toEqual([])
    expect(await nila.call('seeThread', { threadId: thread.id })).toEqual(NOT_FOUND)
    expect(await opens()).toMatchObject({ ok: true })
  })
})

describe('a child who was never confirmed there', () => {
  it('opens nothing for the others when the profile is removed', async () => {
    const { meera, suresh, cousins, child } = on
    const post = await writes(meera.call, 'Her first step', [cousins], forHer())
    must(await removeChild(meera.call, child.id))
    expect(await seePost(suresh.call, post)).toEqual(NOT_FOUND)
    expect(await seesIn(suresh.call, cousins)).toEqual([])
    expect(await seePost(meera.call, post)).toMatchObject({ ok: true })
  })
})
