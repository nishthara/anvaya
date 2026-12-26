import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invitationFor, invite, relativeIn, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeCircle, goesForGood, seeClosedCircles } from '../support/closing'
import { atHome } from '../support/home'
import { everything } from '../support/housekeeping'
import { seesInvitation } from '../support/invitations'
import { appaTellsAStory, must } from '../support/people'
import type { Asked } from '../support/people'
import { lends, seeVoice } from '../support/readings'
import { seesIn, writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

describe('11. Circles and profiles: a closed circle', () => {
  let world: World
  let asked: Asked
  let meera: Someone
  beforeEach(async () => {
    world = await createWorld()
    asked = await appaTellsAStory(world)
    meera = await relativeIn(world, asked.circle, 'Meera')
  })
  afterEach(() => {
    expect(world.problems).toEqual([])
  })
  const closes = async () => must(await closeCircle(asked.arjun, asked.circle, asked.circle.name))
  const namesAt = async (call: Someone['call']) => must(await atHome(call)).circles.map(({ name }) => name)

  it('11.17 A closed circle is gone for everybody at once. For 30 days, which is a setting, whoever ran it can bring it back, with everybody who was in it then and what they had put there.', async () => {
    const { arjun, circle } = asked
    await writes(meera.call, 'The old house', [circle])
    await closes()
    for (const call of [arjun, meera.call]) expect(await namesAt(call)).toEqual([])
    expect((await bringBack(meera.call, circle)).ok).toBe(false)
    must(await bringBack(arjun, circle))
    for (const call of [arjun, meera.call]) {
      expect(await namesAt(call)).toEqual([circle.name])
      expect(await seesIn(call, circle)).toEqual(['The old house'])
    }
  })

  it('11.18 Invitations, private links, letters on their way, lent voices and each yes to a child end when a circle closes. They don’t come back with it. A parent’s new yes is for everybody who is there then.', async () => {
    const { arjun, circle } = asked
    must(await invite(arjun, circle, 'Diya'))
    const token = await invitationFor(world, 'Diya')
    await lends(world, meera.call, [circle])
    await closes()
    must(await bringBack(arjun, circle))
    expect((await seesInvitation(world.browser(), token)).ok).toBe(false)
    expect(must(await seeVoice(meera.call)).voice).toBeNull()
  })

  it('11.19 Its name is free at once, and it counts among nobody’s circles. After its days it is deleted for good.', async () => {
    const { arjun, circle } = asked
    world.change({ circlesPerPersonMax: 1 })
    await closes()
    const another = must(await startAlone(arjun, circle.name))
    await goesForGood(world)
    expect(must(await seeClosedCircles(arjun)).items).toEqual([])
    const { circle: left } = await everything(world)
    expect(left).toHaveLength(1)
    expect(JSON.stringify(left)).toContain(another.id)
  })
})
