import type { PersonId } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { drops, watches } from '../support/calm'
import { PASSWORD, relativeIn, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { linkToPlace, saysIsThem } from '../support/confirming'
import { accepts, joins } from '../support/invitations'
import {
  allowChild,
  bothParents,
  childrenIn,
  keepFromNewcomer,
  letNewcomerSee,
  letsAllSee,
  seeNewcomers,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { found } from '../support/safety'
import { childs, setMyTag, tagSeen } from '../support/tags'
import { seePost, seesIn, writes } from '../support/timelines'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
beforeEach(async () => {
  on = await twoCircles()
})
afterEach(() => {
  expect(on.world.problems).toEqual([])
})
const posts = () => writes(on.meera.call, 'Her first step', [on.cousins], { forChildId: on.child.id })
const knows = async ({ call }: Pick<Someone, 'call'>) => must(await childrenIn(call, on.cousins)).items.length === 1
const asked = async ({ call }: Someone) => must(await seeNewcomers(call)).items

it('30.20 Whoever comes into a circle after a parent’s yes finds nothing of the child there: not the nickname, nor what was shared for them, nor their name in a tag. Nor can they tell that there is anything.', async () => {
  const { world, meera, arjun, suresh, cousins, child } = on
  must(await allowChild(meera.call, child.id, cousins))
  must(await setMyTag(arjun.call, cousins, childs(child.id, 'uncle')))
  const post = await posts()
  await world.settle()
  const ravi = await relativeIn(world, cousins, 'Ravi')
  expect(await seesIn(suresh.call, cousins)).toEqual(['Her first step'])
  expect(await seesIn(ravi.call, cousins)).toEqual([])
  expect(await knows(ravi)).toBe(false)
  expect(await tagSeen(ravi.call, cousins, arjun.id)).toBe('uncle')
  const theirs = await found(ravi.call, cousins)
  for (const what of ['Bujji', 'first step', child.id, post]) expect(theirs).not.toContain(what)
  expect(await seePost(ravi.call, post)).toEqual(await seePost(ravi.call, crypto.randomUUID()))
  expect(await asked(ravi)).toEqual([])
})

it('30.21 Every parent in that circle is asked about each of them, and only their yes opens it. Who said "not now" is told to nobody.', async () => {
  const { world, meera, arjun, cousins, child } = on
  await bothParents(on, [cousins])
  const post = await posts()
  const ravi = await relativeIn(world, cousins, 'Ravi')
  await world.settle()
  const [one] = await asked(meera)
  const { id = '' } = one ?? {}
  expect(one).toMatchObject({ child: { name: 'Bujji' }, circle: { name: 'Cousins' }, person: { name: 'Ravi' } })
  const before = await asked(arjun)
  must(await keepFromNewcomer(meera.call, child.id, id))
  expect(await asked(arjun)).toEqual(before)
  must(await letNewcomerSee(arjun.call, child.id, id))
  expect(await knows(ravi)).toBe(false)
  expect(await asked(arjun)).toMatchObject([{ saidYes: true, waitsFor: [{ name: 'Meera' }] }])
  must(await letNewcomerSee(meera.call, child.id, id))
  expect(await knows(ravi)).toBe(true)
  expect((await seePost(ravi.call, post)).ok).toBe(true)
})

it('30.22 Coming back is coming anew. Somebody without an account counts from when they were added, and "Yes, that’s them" opens no more than a parent had already allowed. An earlier yes stays good for whoever was there.', async () => {
  const { world, meera, suresh, cousins, child } = on
  const add = async (callName: string) => {
    const person = { circleId: cousins.id, name: callName, callName, language: 'ta-IN' }
    return must(await send<{ id: PersonId }>(meera.call, 'addMember', person)).id
  }
  const joinsAs = async (place: PersonId): Promise<Someone> => {
    const call = world.browser()
    const account = { email: `${place}@example.com`, password: PASSWORD }
    const { id } = must(await joins(call, await linkToPlace(meera.call, cousins, place), account))
    must(await saysIsThem(meera.call, cousins, id, true))
    return { call, id }
  }
  const before = await add('Paati')
  must(await allowChild(meera.call, child.id, cousins))
  const after = await add('Thatha')
  expect(await knows(await joinsAs(before))).toBe(true)
  expect(await knows(await joinsAs(after))).toBe(false)

  expect(await knows(suresh)).toBe(true)
  const hears = await watches(suresh.call)
  must(await send(meera.call, 'removeMember', { circleId: cousins.id, personId: suresh.id }))
  expect(drops(await hears(), cousins.id)).toBe(true)
  const who = { kind: 'new', name: 'Suresh', callName: 'Suresh', language: 'ta-IN' }
  const again = must(await send<{ linkUrl: string }>(meera.call, 'invite', { circleId: cousins.id, who }))
  must(await accepts(suresh.call, again.linkUrl.split('#')[1] ?? ''))
  expect(await knows(suresh)).toBe(false)
  await letsAllSee(meera.call, child.id)
  expect(await knows(suresh)).toBe(true)
})
