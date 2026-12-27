import type { Circle } from '@anvaya/shared'
import { beforeEach, expect, it } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { circlesInOrder } from '../../web/src/flows/home'
import { relativeIn, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { circlesOf } from '../support/circles-at-home'
import { circleTimelineOf, letterWorld, twoWriters, writeTo } from '../support/letters'
import type { LetterWorld } from '../support/letters'
import { must } from '../support/people'
import { report } from '../support/safety'
import { seeCircleTimeline, writes } from '../support/timelines'

let world: LetterWorld
let arjun: Someone
let meera: Someone
let kavya: Someone
let family: Circle
beforeEach(async () => {
  world = await letterWorld('2027-01-10T06:00:00Z')
  ;({ arjun, meera, circle: family } = await twoWriters(world))
  kavya = await relativeIn(world, family, 'Kavya')
})
const all = async (call: Call) => [await circleTimelineOf(call, family), await circlesOf(call)]

it('every order and every day answers the same to somebody else in the circle', async () => {
  await writes(arjun.call, 'One', [family])
  await writes(arjun.call, 'Two', [family])
  await world.settle()
  const asks = [
    {},
    { order: 'happened' },
    { from: '2027-01-10', to: '2027-01-10' },
    { from: '2027-01-11' },
    { limit: 2 },
    { order: 'arrived', to: '2027-01-10', limit: 2 },
  ]
  const answers = () => Promise.all(asks.map((one) => seeCircleTimeline(kavya.call, family, one)))
  const [before, home] = [await answers(), await all(kavya.call)]
  must(await writeTo(arjun.call, family, meera, 'Only for you'))
  await world.settle()
  expect([await answers(), await all(kavya.call)]).toEqual([before, home])
})

it('the circles of somebody else keep their times and their order at home', async () => {
  const cousins = must(await startAlone(kavya.call, 'Cousins'))
  const theirs = async () => {
    const circles = await circlesOf(kavya.call)
    return [circles, circlesInOrder(circles).map(({ name }) => name)]
  }
  await writes(arjun.call, 'One', [family])
  world.clock.pass({ hours: 1 })
  await writes(kavya.call, 'Two', [cousins])
  await world.settle()
  const before = await theirs()
  expect(before[1]).toEqual(['Cousins', 'Raman family'])
  world.clock.pass({ hours: 1 })
  must(await writeTo(arjun.call, family, meera, 'Only for you'))
  expect(await theirs()).toEqual(before)
  world.clock.pass({ days: 5 })
  await world.settle()
  expect(await theirs()).toEqual(before)
  // Its two do have it, so the comparison is about something.
  for (const { call } of [arjun, meera]) expect((await circleTimelineOf(call, family)).items[0]?.kind).toBe('letter')
})

it('a place on the page of its reader is none for anybody else', async () => {
  must(await writeTo(arjun.call, family, meera, 'Older'))
  must(await writeTo(arjun.call, family, meera, 'Newer'))
  const { next } = must(await seeCircleTimeline(meera.call, family, { limit: 1 }))
  expect(next).not.toBeNull()
  const theirs = await seeCircleTimeline(kavya.call, family, { limit: 1, before: next ?? '' })
  expect(theirs.ok).toBe(false)
})

it('a report changes nothing for anybody else, and its reader is rid of it', async () => {
  const { id } = must(await writeTo(arjun.call, family, meera, 'Only for you'))
  const before = await all(kavya.call)
  must(await report(meera.call, { kind: 'letter', id } as never))
  await world.settle()
  expect(await all(kavya.call)).toEqual(before)
  const [home] = await circlesOf(meera.call)
  const { items } = await circleTimelineOf(meera.call, family)
  expect(items.length > 0).toBe(home?.lastArrivedAt !== null)
  expect(items.some(({ isNew }) => isNew)).toBe(home?.hasNew)
})
