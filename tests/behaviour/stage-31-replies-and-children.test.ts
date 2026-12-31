import type { Circle } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drops, minutesUntil, NOTHING, WAIT, watches } from '../support/calm'
import { removeChild } from '../support/children'
import { relativeIn, removeMember, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import { hoursPass } from '../support/events'
import { seeMedia } from '../support/media'
import { changeMemory, createMemory, seeMemory } from '../support/memories'
import { keepChildOut, letsAllSee } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, replies, seeReplies, sendReply, speaks, under } from '../support/replies'
import { NOT_FOUND } from '../support/safety'
import { childAtHome } from '../support/taken-down'
import { joins, writes } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/**
 * Meera's child is allowed in the family's circle, where Arjun and Raman are. Suresh and Kavya are cousins: they are with
 * Meera and Arjun in the other one, and see nothing of the child.
 */
let family: TwoCircles
let kavya: Someone
beforeEach(async () => {
  family = await childAtHome()
  kavya = await relativeIn(family.world, family.cousins, 'Kavya')
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

/** Two memories of Meera's in the cousins' circle, and only in one of them is something for her child. */
async function memories(circles: Circle[] = [family.cousins]) {
  const { world, meera, circle, child } = family
  const hers = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
  await world.settle()
  const make = async (title: string, things: object[]) => {
    const circleIds = circles.map(({ id }) => id)
    return under('memory', must(await createMemory(meera.call, { title, circleIds, things })).id)
  }
  const [withHer, without] = [await make('Spring', [{ kind: 'post', id: hers }]), await make('Autumn', [])]
  await world.settle()
  return { hers, withHer, without }
}

describe('31 replies where something is for a child', () => {
  it('31.15 under a memory a reply waits only for whoever sees there that something is for a child', async () => {
    const { world, arjun, suresh, cousins } = family
    const { withHer, without } = await memories()
    world.change({ shareWaitMinutes: WAIT })
    const opensIn = async ({ call }: Someone, to: typeof withHer, text: string) => {
      const { opensAt } = must(await sendReply(call, cousins, to, { text }))
      return opensAt === undefined ? null : Math.round(minutesUntil(opensAt))
    }
    expect(await opensIn(suresh, withHer, 'Nice garden')).toBe(null)
    expect(await opensIn(suresh, without, 'Nice trees')).toBe(null)
    expect(await opensIn(arjun, withHer, 'How she walks')).toBe(WAIT)
    expect(await opensIn(arjun, without, 'How yellow')).toBe(null)
  })

  it('31.14 a reply of somebody who sees the child is only there for others who do, and nobody else learns of it', async () => {
    const { world, arjun, meera, suresh, cousins } = family
    const { withHer } = await memories()
    const screens = [await watches(suresh.call), await watches(kavya.call)]
    const recordingId = await speaks(world, arjun)
    const said = must(await sendReply(arjun.call, cousins, withHer, { text: 'How she walks', recordingId })).id
    await world.settle()
    for (const hears of screens) expect(await hears()).toMatchObject(NOTHING)
    await replies(world, suresh, cousins, withHer, 'Nice garden')

    for (const who of [arjun, meera]) {
      expect(await readsUnder(who, cousins, withHer)).toEqual(['How she walks', 'Nice garden'])
    }
    must(await setRole(meera.call, cousins, suresh.id, 'core'))
    for (const { call } of [suresh, kavya]) {
      const page = must(await seeReplies(call, cousins, withHer, { limit: 1 }))
      expect([page.items.map(({ text }) => text), page.next]).toEqual([['Nice garden'], null])
      expect(await seeMedia(call, recordingId)).toEqual(NOT_FOUND)
      expect(await call('takeOutPost', { circleId: cousins.id, postId: said })).toEqual(NOT_FOUND)
      expect(await call('report', { what: { kind: 'post', id: said }, category: 'other' })).toEqual(NOT_FOUND)
    }
    expect(JSON.stringify(must(await seeMemory(kavya.call, withHer.id)))).not.toContain(said)
  })

  it('31.16 what was said before anything for the child came into the memory stays', async () => {
    const { world, arjun, meera, suresh, cousins } = family
    const { hers, without } = await memories()
    await replies(world, arjun, cousins, without, 'How yellow')
    const hears = await watches(suresh.call)
    const things = [{ kind: 'post', id: hers }]
    must(await changeMemory(meera.call, without.id, { title: 'Autumn', things }))
    await world.settle()
    expect((await hears()).gone).toEqual([])
    await replies(world, arjun, cousins, without, 'How she walks')
    expect(await readsUnder(suresh, cousins, without)).toEqual(['How yellow'])
    expect(await readsUnder(meera, cousins, without)).toEqual(['How yellow', 'How she walks'])
  })

  it('31.17 it goes once the child is hidden from somebody, whichever way, and stays away when the profile goes', async () => {
    for (const how of ['the child leaves the circle', 'they are taken out of it']) {
      family = await childAtHome()
      const { world, arjun, meera, suresh, circle, cousins, child } = family
      await hoursPass(world.db, 1, ['circle_member'])
      const { withHer } = await memories()
      const said = await replies(world, arjun, cousins, withHer, 'How she walks')
      await replies(world, suresh, cousins, withHer, 'Nice garden')
      await joins(world, circle, suresh)
      expect([how, await readsUnder(suresh, cousins, withHer)]).toEqual([how, ['Nice garden']])
      await letsAllSee(meera.call, child.id)
      expect([how, await readsUnder(suresh, cousins, withHer)]).toEqual([how, ['How she walks', 'Nice garden']])

      const hears = await watches(suresh.call)
      if (how === 'they are taken out of it') must(await removeMember(meera.call, circle, suresh.id))
      else must(await keepChildOut(meera.call, child.id, circle))
      expect([how, drops(await hears(), said)]).toEqual([how, true])
      expect([how, await readsUnder(suresh, cousins, withHer)]).toEqual([how, ['Nice garden']])

      must(await removeChild(meera.call, child.id))
      await world.settle()
      expect([how, await readsUnder(suresh, cousins, withHer)]).toEqual([how, ['Nice garden']])
      expect([how, await readsUnder(meera, cousins, withHer)]).toEqual([how, ['How she walks', 'Nice garden']])
      // Meera's post is still hers, and was for the child.
      await replies(world, meera, cousins, withHer, 'And runs')
      expect([how, await readsUnder(suresh, cousins, withHer)]).toEqual([how, ['Nice garden']])
      // Arjun as well, once the post isn't there for him any more. What he wrote himself is his.
      const later = how === 'they are taken out of it' ? ['And runs'] : []
      const arjuns = ['How she walks', 'Nice garden', ...later]
      expect([how, await readsUnder(arjun, cousins, withHer)]).toEqual([how, arjuns])
      // As when they had left and come back.
      const back = 'update circle_member set came_at = now(), coming_id = gen_random_uuid() where person_id = $1'
      await world.db.query(back, [suresh.id])
      expect([how, await readsUnder(suresh, cousins, withHer)]).toEqual([how, ['Nice garden']])
      const nila = await relativeIn(world, cousins, 'Nila')
      expect([how, await readsUnder(nila, cousins, withHer)]).toEqual([how, ['Nice garden']])
      expect(world.problems).toEqual([])
    }
  })
})
