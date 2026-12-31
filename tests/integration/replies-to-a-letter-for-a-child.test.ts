import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { drops, minutesUntil, watches } from '../support/calm'
import { removeChild } from '../support/children'
import { leaveCircle } from '../support/circles'
import type { Someone } from '../support/circles'
import { hoursPass } from '../support/events'
import { seeLetter, sendLetter } from '../support/letters'
import { seeMedia } from '../support/media'
import { askParent, becomeParent, bothParents, keepChildOut, letsAllSee, stepBack } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, replies, sendReply, speaks, under } from '../support/replies'
import { childAtHome } from '../support/taken-down'
import { joins } from '../support/timelines'

/** SPEC 31.14 and 31.17, under a letter: a reply is for those who see the child that the letter is for. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
  await hoursPass(family.world.db, 1, ['circle_member'])
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

/** Meera's letter to everyone, for the child. */
async function hers() {
  const { world, meera, circle, child } = family
  const letter = { to: 'everyone' as const, text: 'Her first steps', forChildId: child.id }
  const { id } = must(await sendLetter(meera.call, circle, letter))
  await world.settle()
  await world.tick()
  await world.settle()
  return { id, to: under('letter', id) }
}

/** Coming back is coming anew: see 30.22. */
async function comesBack(who: Someone) {
  const { world, circle } = family
  await joins(world, circle, who)
  await world.db.query('update circle_member set came_at = now(), coming_id = gen_random_uuid() where person_id = $1', [
    who.id,
  ])
}

it('a reply is there for as long as the child is, also on open screens', async () => {
  const { world, arjun, meera, appa, circle, child } = family
  const { id, to } = await hers()
  const recordingId = await speaks(world, arjun)
  const said = must(await sendReply(arjun.call, circle, to, { text: 'How she walks', recordingId })).id
  await world.settle()
  for (const who of [arjun, meera, appa]) expect(await readsUnder(who, circle, to)).toEqual(['How she walks'])
  const hears = await watches(appa.call)
  must(await keepChildOut(meera.call, child.id, circle))
  await world.settle()
  expect(drops(await hears(), said)).toBe(true)
  // The letter in their hand stays, and so does what they say from now on.
  expect((await seeLetter(appa.call, id)).ok).toBe(true)
  await replies(world, arjun, circle, to, 'Nice garden')
  expect(await readsUnder(appa, circle, to)).toEqual(['Nice garden'])
  expect((await seeMedia(appa.call, recordingId)).ok).toBe(false)
  for (const who of [arjun, meera]) expect(await readsUnder(who, circle, to)).toEqual(['How she walks', 'Nice garden'])
})

it.each(['before the child goes', 'after it'])(
  'whoever comes back %s finds what is said from then on',
  async (when) => {
    const { world, arjun, meera, appa, circle, child } = family
    const { to } = await hers()
    await replies(world, arjun, circle, to, 'Before')
    must(await leaveCircle(appa.call, circle))
    await replies(world, arjun, circle, to, 'How she walks')
    if (when !== 'after it') await comesBack(appa)
    must(await keepChildOut(meera.call, child.id, circle))
    if (when === 'after it') await comesBack(appa)
    await world.settle()
    expect(await readsUnder(appa, circle, to)).not.toContain('How she walks')
    expect(await readsUnder(meera, circle, to)).toEqual(['Before', 'How she walks'])
  },
)

it.each([true, false])(
  'a parent steps back, and what is said once the child has gone is for all: %s',
  async (atOnce) => {
    const { world, arjun, meera, appa, suresh, circle, child } = family
    if (atOnce) {
      // The other parent isn't in this circle, so the child goes from it with her.
      must(await askParent(meera.call, child.id, suresh))
      must(await becomeParent(suresh.call, child.id, [circle]))
    } else await bothParents(family, [circle])
    const { to } = await hers()
    await replies(world, arjun, circle, to, 'How she walks')
    must(await stepBack(meera.call, child.id))
    if (!atOnce) {
      expect(await readsUnder(appa, circle, to)).toEqual(['How she walks'])
      must(await keepChildOut(arjun.call, child.id, circle))
    }
    await world.settle()
    await replies(world, appa, circle, to, 'Nice garden')
    await replies(world, meera, circle, to, 'It is')
    expect(await readsUnder(appa, circle, to)).toEqual(['Nice garden', 'It is'])
    for (const who of [arjun, meera])
      expect(await readsUnder(who, circle, to)).toEqual(expect.arrayContaining(['Nice garden', 'It is']))
    expect(await readsUnder(meera, circle, to)).not.toContain('How she walks')
  },
)

it('a reply waits as long as the child is there, also once whoever wrote the letter is no parent any more', async () => {
  const { world, arjun, meera, appa, circle, child } = family
  await bothParents(family, [circle])
  const { to } = await hers()
  must(await stepBack(meera.call, child.id))
  world.change({ shareWaitMinutes: 10 })
  const { opensAt } = must(await sendReply(appa.call, circle, to, { text: 'So soon' }))
  expect(minutesUntil(opensAt)).toBeCloseTo(10, 0)
  await world.settle()
  expect(await readsUnder(arjun, circle, to)).toEqual([])
  must(await keepChildOut(arjun.call, child.id, circle))
  expect(must(await sendReply(appa.call, circle, to, { text: 'Nice garden' })).opensAt).toBeUndefined()
  expect(await readsUnder(meera, circle, to)).toEqual(['Nice garden'])
})

it('a reply of somebody who has yet to be shown the child opens at once, as under any letter', async () => {
  const { world, arjun, meera, appa, circle, child } = family
  await bothParents(family, [circle])
  const { to } = await hers()
  must(await stepBack(meera.call, child.id))
  must(await leaveCircle(appa.call, circle))
  await comesBack(appa)
  world.change({ shareWaitMinutes: 10 })
  expect(must(await sendReply(appa.call, circle, to, { text: 'Nice garden' })).opensAt).toBeUndefined()
  expect(must(await sendReply(arjun.call, circle, to, { text: 'How she walks' })).opensAt).toBeDefined()
  await letsAllSee(arjun.call, child.id)
  expect(must(await sendReply(appa.call, circle, to, { text: 'So soon' })).opensAt).toBeDefined()
})

it('once the profile is gone, a reply is there for those who had come at least a minute before it', async () => {
  const { world, arjun, meera, appa, circle, child } = family
  await letsAllSee(meera.call, child.id)
  const { to } = await hers()
  const said = await replies(world, arjun, circle, to, 'How she walks')
  must(await removeChild(meera.call, child.id))
  await world.settle()
  const came = (before: string) =>
    world.db.query(
      `update circle_member set came_at = (select created_at from post where id = $1) - $2::interval where person_id = $3`,
      [said, before, appa.id],
    )
  await came('61 seconds')
  expect(await readsUnder(appa, circle, to)).toEqual(['How she walks'])
  await came('59 seconds')
  expect(await readsUnder(appa, circle, to)).toEqual([])
})
