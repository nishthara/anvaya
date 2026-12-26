import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import {
  NOT_FOUND,
  openView,
  previewFor,
  putOnShelf,
  removeChild,
  seeChildren,
  seeShelf,
  seeStories,
  seeStory,
  shelves,
  tellsAStory,
  TITLE,
  withAChild,
} from '../support/children'
import type { Household } from '../support/children'
import { leaveCircle, PASSWORD, removeMember, send, startAlone } from '../support/circles'
import { bringBack, closeCircle } from '../support/closing'
import { allowChild, childrenIn, circlesOf, keepOutChildren } from '../support/parents'
import { must } from '../support/people'
import { report } from '../support/safety'
import { joins } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

/** What could still be on a child's shelf, or be learned, once a parent is out of a circle or can't hear a story there. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

let world: World
let family: Household
beforeEach(async () => {
  world = await createWorld()
  family = await withAChild(world)
})
afterEach(() => {
  expect(world.problems).toEqual([])
})

const signedIn = async (email: string): Promise<Call> => {
  const call = world.browser()
  must(await call('signIn', { email, password: PASSWORD }))
  return call
}
const turnIdsOn = async (call: Call) => must(await seeShelf(call, family.child.id)).items.map(({ turnId }) => turnId)

interface There {
  cousins: Household['circle']
  storyId: Household['storyId']
}
const ENDS: Record<string, (there: There) => Promise<unknown>> = {
  'she reports it': ({ storyId }) =>
    signedIn('meera@example.com').then((call) => report(call, { kind: 'turn', id: storyId })),
  'an admin takes it out': ({ cousins, storyId }) =>
    send(family.arjun.call, 'takeOutStory', { circleId: cousins.id, turnId: storyId }),
  'she is taken out': ({ cousins }) => removeMember(family.arjun.call, cousins, family.meera.id),
  'she leaves': ({ cousins }) => signedIn('meera@example.com').then((call) => leaveCircle(call, cousins)),
  'no child may be there': ({ cousins }) => keepOutChildren(family.arjun.call, cousins),
  'the circle is closed': ({ cousins }) =>
    closeCircle(family.arjun.call, cousins, cousins.name, { password: PASSWORD }),
}

describe('a story from another circle, on the shelf of an open child’s view', () => {
  it.each(Object.keys(ENDS))('is gone at once when %s, and the others stay', async (how) => {
    const { arjun, meera, child } = family
    const cousins = must(await startAlone(arjun.call, 'Cousins'))
    await joins(world, cousins, meera)
    const { storyId } = await tellsAStory(world, { arjun, circle: cousins })
    await shelves(meera.call, child.id, storyId, 'From the cousins')
    await shelves(meera.call, child.id, family.storyId)
    const { mark } = must(await previewFor(meera.call, child.id, storyId))
    const phone = await signedIn('meera@example.com')
    must(await openView(phone, child.id))
    must(await seeStory(phone, storyId))

    expect(await ENDS[how]?.({ cousins, storyId })).toMatchObject({ ok: true })
    expect(must(await seeStories(phone)).items.map(({ turnId }) => turnId)).toEqual([family.storyId])
    expect(await seeStory(phone, storyId)).toEqual(NOT_FOUND)
    must(await seeStory(phone, family.storyId))
    expect(await turnIdsOn(meera.call)).toEqual([family.storyId])
    expect(await previewFor(meera.call, child.id, storyId)).toEqual(NOT_FOUND)
    // Nor with a mark from before.
    expect(await putOnShelf(meera.call, child.id, storyId, mark, TITLE)).toEqual(NOT_FOUND)
  })
})

it('one parent taken out loses only their own shelf from there, and learns nothing of the other’s', async () => {
  const { arjun, meera, circle, child, storyId } = family
  must(await allowChild(meera.call, child.id, circle))
  must(await send(meera.call, 'askParent', { childId: child.id, personId: arjun.id }))
  must(await send(arjun.call, 'becomeParent', { childId: child.id, iAmTheirGuardian: true, circleIds: [circle.id] }))
  await shelves(meera.call, child.id, storyId)
  await shelves(arjun.call, child.id, storyId, 'His own title')
  const phone = await signedIn('arjun@example.com')
  must(await openView(phone, child.id))
  must(await removeMember(arjun.call, circle, meera.id))
  expect(await turnIdsOn(meera.call)).toEqual([])
  expect(await turnIdsOn(arjun.call)).toEqual([storyId])
  expect(must(await seeStories(phone)).items).toMatchObject([{ title: 'His own title' }])
  expect(JSON.stringify(must(await seeShelf(meera.call, child.id)))).not.toContain('His own title')
})

it('a lone parent who was taken out can’t let the child in there from outside, nor name the circle any more', async () => {
  const { arjun, meera, circle, child } = family
  must(await allowChild(meera.call, child.id, circle))
  must(await removeMember(arjun.call, circle, meera.id))
  expect(await allowChild(meera.call, child.id, circle)).toEqual(NOT_FOUND)
  expect(must(await circlesOf(meera.call, child.id)).items).toEqual([])
  const [mine] = must(await seeChildren(meera.call)).items
  expect(JSON.stringify(mine)).not.toContain(circle.id)
  // Coming back shows the child to nobody.
  await joins(world, circle, meera)
  expect(must(await childrenIn(arjun.call, circle)).items).toEqual([])
  must(await removeChild(meera.call, child.id))
  expect(must(await seeChildren(meera.call)).items).toEqual([])
})

it('a parent in no circle at all can still open the child’s phone, and remove the child', async () => {
  const { meera, circle, child } = family
  must(await leaveCircle(meera.call, circle))
  const phone = await signedIn('meera@example.com')
  must(await openView(phone, child.id, '10_minutes'))
  expect(must(await seeStories(phone)).items).toEqual([])
  must(await removeChild(meera.call, child.id))
  expect((await seeStories(phone)).ok).toBe(false)
})

it('whoever was taken out before the circle closed gets nothing back when it opens again', async () => {
  const { arjun, meera, circle, child, storyId } = family
  await shelves(meera.call, child.id, storyId)
  must(await removeMember(arjun.call, circle, meera.id))
  must(await closeCircle(arjun.call, circle, circle.name, { password: PASSWORD }))
  must(await bringBack(arjun.call, circle))
  expect(await turnIdsOn(meera.call)).toEqual([])
  expect(must(await childrenIn(arjun.call, circle)).items).toEqual([])
})
