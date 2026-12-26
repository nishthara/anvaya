import { beforeEach, expect, it, vi } from 'vitest'
import { createChild } from '../support/children'
import { relativeIn, send, setRole, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { seeLetter, sendLetter } from '../support/letters'
import { createMemory, put, seeMemory } from '../support/memories'
import { allowChild, BUJJI, letsAllSee, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { letItBack, onlyDown, takeDown } from '../support/taken-down'
import { seePost, seePostSharing, sharePost, writes } from '../support/timelines'

/** SPEC 30.14 to 30.22: what is hidden from somebody new with a child, and what was taken out, hold beside each other. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
const NOT_FOUND = { ok: false, error: 'not_found' }
const NOWHERE = '00000000-0000-4000-8000-000000000000'

let on: TwoCircles
let ravi: Someone
let post: string
beforeEach(async () => {
  on = await twoCircles()
  const { world, meera, cousins, child } = on
  must(await allowChild(meera.call, child.id, cousins))
  post = await writes(meera.call, 'Her first step', [cousins], { forChildId: child.id })
  ravi = await relativeIn(world, cousins, 'Ravi')
  await world.settle()
})

it('lets nobody take out, or learn of, what is for a child they are new to', async () => {
  const { meera, cousins, world } = on
  const home = must(await startAlone(ravi.call, 'At home'))
  const own = must(await createChild(ravi.call, home, { ...BUJJI, name: 'Kutty' }))
  must(await allowChild(ravi.call, own.id, cousins))
  await world.settle()
  const tries = async (id: string) => [
    await takeDown(ravi.call, cousins, { kind: 'post', id }),
    await send(ravi.call, 'takeOutPost', { circleId: cousins.id, postId: id }),
  ]
  expect(await tries(post)).toEqual([expect.objectContaining(NOT_FOUND), expect.anything()])
  must(await setRole(meera.call, cousins, ravi.id, 'core'))
  expect(await tries(post)).toEqual(await tries(NOWHERE))
  expect((await seePost(on.suresh.call, post)).ok).toBe(true)
})

it('keeps what comes back after a yes from whoever is still new, until the parent lets them see', async () => {
  const { meera, suresh, cousins, child, world } = on
  const what = { kind: 'post' as const, id: post }
  must(await send(suresh.call, 'seePost', { postId: post }))
  must(await setRole(meera.call, cousins, suresh.id, 'core'))
  must(await send(suresh.call, 'takeOutPost', { circleId: cousins.id, postId: post }))
  // Shared anew it would be in the circle's list, and still nobody finds it.
  const down = await onlyDown(meera.call, what)
  expect(await seePost(suresh.call, post)).toMatchObject(NOT_FOUND)
  must(await letItBack(suresh.call, down.id))
  must(await seePostSharing(meera.call, post, cousins))
  must(await sharePost(meera.call, post, cousins))
  await world.settle()
  expect([(await seePost(suresh.call, post)).ok, (await seePost(ravi.call, post)).ok]).toEqual([true, false])
  await letsAllSee(meera.call, child.id)
  expect((await seePost(ravi.call, post)).ok).toBe(true)
})

it('opens nothing that was taken out when a parent lets somebody new see the child', async () => {
  const { meera, suresh, cousins, child, world } = on
  must(await setRole(meera.call, cousins, suresh.id, 'core'))
  must(await send(suresh.call, 'takeOutPost', { circleId: cousins.id, postId: post }))
  const letter = { to: 'everyone' as const, text: 'Her first step', forChildId: child.id }
  const sent = must(await sendLetter(meera.call, cousins, letter)).id
  const memory = { title: 'Our year', things: [put('post', post)], circleIds: [cousins.id] }
  const { id } = must(await createMemory(meera.call, memory))
  await world.settle()
  await world.tick()
  await letsAllSee(meera.call, child.id)
  await world.settle()
  expect([(await seePost(ravi.call, post)).ok, (await seeLetter(ravi.call, sent)).ok]).toEqual([false, false])
  expect(must(await seeMemory(ravi.call, id)).things).toEqual([])
})
