import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  seeChildren,
  seePhones,
  seeShelf,
  seeStories,
  seeStory,
  seeView,
  VIEW_OPEN,
  handedOver,
} from '../support/children'
import { endViews, leaveView, NOT_FOUND } from '../support/children'
import { PASSWORD } from '../support/circles'
import { bringBack, closeCircle, goesForGood } from '../support/closing'
import { seeCircles } from '../support/home'
import { minutesPass } from '../support/letter-drafts'
import { must } from '../support/people'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

vi.setConfig({ testTimeout: 60_000 })
let world: World
beforeEach(async () => {
  world = await createWorld()
})
afterEach(() => {
  expect(world.problems).toEqual([])
})

const another = async () => {
  const call = world.browser()
  must(await call('signIn', { email: 'meera@example.com', password: PASSWORD }))
  return call
}
const NOTHING = { items: [], next: null }

describe('a phone in a child’s hand whose circle closes', () => {
  it('has nothing to hear from that moment, and stays locked until the parent proves themselves', async () => {
    const { phone, arjun, circle, storyId } = await handedOver(world, '20_minutes')
    must(await seeStory(phone, storyId))
    must(await closeCircle(arjun.call, circle, circle.name, { password: PASSWORD }))
    expect(must(await seeStories(phone))).toEqual(NOTHING)
    expect(await seeStory(phone, storyId)).toEqual(NOT_FOUND)
    // An empty shelf isn't a time that is over.
    expect(must(await seeView(phone)).secondsLeft).toBeGreaterThan(0)
    expect(await seeCircles(phone)).toEqual(VIEW_OPEN)
    expect(await bringBack(phone, circle)).toEqual(VIEW_OPEN)
    must(await leaveView(phone, { password: PASSWORD }))
    expect(must(await seeCircles(phone)).items).toEqual([])
    expect(must(await seeChildren(phone)).items).toHaveLength(1)
  })

  it('has its story again when the circle is back, but never more time', async () => {
    const { phone, arjun, circle, storyId, child } = await handedOver(world, '10_minutes')
    must(await closeCircle(arjun.call, circle, circle.name, { password: PASSWORD }))
    await minutesPass(world, 6)
    must(await bringBack(arjun.call, circle))
    expect(must(await seeView(phone)).secondsLeft).toBeLessThanOrEqual(240)
    const shelf = must(await seeShelf(await another(), child.id)).items.length
    expect(must(await seeStories(phone)).items).toHaveLength(shelf)
    expect((await seeStory(phone, storyId)).ok).toBe(shelf === 1)
    await minutesPass(world, 4)
    expect(must(await seeView(phone)).secondsLeft).toBe(0)
    expect(must(await seeStories(phone))).toEqual(NOTHING)
    expect(await seeStory(phone, storyId)).toEqual(NOT_FOUND)
  })

  it('can still be ended from another phone and left, while it is closed', async () => {
    const { phone, arjun, circle, child } = await handedOver(world)
    const other = await another()
    must(await closeCircle(arjun.call, circle, circle.name, { password: PASSWORD }))
    expect(must(await seePhones(other, child.id)).openOn).toHaveLength(1)
    must(await endViews(other, child.id))
    expect(must(await seeView(phone)).secondsLeft).toBe(0)
    must(await leaveView(phone, { password: PASSWORD }))
    expect(must(await seeCircles(phone)).items).toEqual([])
  })

  it('never opens the parent’s own things by itself when the circle has gone for good', async () => {
    const { phone, arjun, circle, storyId } = await handedOver(world)
    must(await closeCircle(arjun.call, circle, circle.name, { password: PASSWORD }))
    await goesForGood(world)
    // The child's page stays with its parent, so this is still the child's phone, with nothing on it from there.
    expect(must(await seeStories(phone))).toEqual(NOTHING)
    expect(await seeStory(phone, storyId)).toEqual(NOT_FOUND)
    const answers = {
      profile: await phone('seeProfile', {}),
      circles: await seeCircles(phone),
      children: await seeChildren(phone),
      closed: await bringBack(phone, circle),
    }
    for (const [name, answer] of Object.entries(answers)) expect([name, answer]).toEqual([name, VIEW_OPEN])
    must(await leaveView(phone, { password: PASSWORD }))
    expect(must(await seeChildren(phone)).items).toHaveLength(1)
  })
})
