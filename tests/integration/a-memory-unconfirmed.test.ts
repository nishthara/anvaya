import { beforeEach, expect, it, vi } from 'vitest'
import { createChild, removeChild } from '../support/children'
import { relativeIn, send, setRole, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { asks, says } from '../support/gatherings'
import { createMemory, put, seeMemory } from '../support/memories'
import type { Put } from '../support/memories'
import {
  allowChild,
  askWhoseChild,
  BUJJI,
  decideDoubt,
  keepChildOut,
  saysOfAll,
  seeDoubts,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { NOT_FOUND, twoAdmins } from '../support/safety'
import { takeDown } from '../support/taken-down'
import { unsharePost, writes } from '../support/timelines'
import { asksWhoseChild } from '../support/world'

/** Nobody has said yet whose child it is, and what was made for the child leaves the circle, while the memory stays. SPEC, "Memories are no part of it". */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let on: TwoCircles
let kavya: Someone
let seen: unknown[]
beforeEach(async () => {
  on = await twoCircles()
  kavya = await relativeIn(on.world, on.cousins, 'Kavya')
  await asksWhoseChild(on.world)
  seen = []
})
/** Arjun says so, and then the others there see the child. */
const isKnownThere = async () => {
  must(await askWhoseChild(on.meera.call, on.child.id, on.circle, on.arjun))
  await saysOfAll(on.arjun.call, true)
}
const remembers = async (things: Put[], circles: { id: string }[]) => {
  const circleIds = circles.map(({ id }) => id)
  const { id } = must(await createMemory(on.meera.call, { title: 'Our year', things, circleIds }))
  await on.world.settle()
  await on.world.tick()
  return id
}
const looks = async (id: string) => {
  await on.world.settle()
  seen.push(must(await seeMemory(kavya.call, id)).someForOthers)
}

/** Only a parent can do any of these: nobody else sees the post yet. */
const LEAVES: Record<string, (postId: string) => Promise<unknown>> = {
  'isn’t shared there any more': async (postId) => must(await unsharePost(on.meera.call, postId, on.cousins)),
  'is taken out by a parent who runs the circle': async (postId) =>
    must(await send(on.meera.call, 'takeOutPost', { circleId: on.cousins.id, postId })),
  'goes with a no to the circle': async () => must(await keepChildOut(on.meera.call, on.child.id, on.cousins)),
}
it.each(Object.entries(LEAVES))('says nothing when the post %s, nor after the child', async (_how, leaves) => {
  const { meera, child, cousins } = on
  must(await allowChild(meera.call, child.id, cousins))
  const post = await writes(meera.call, 'Her first step', [cousins], { forChildId: child.id })
  const id = await remembers([put('post', post)], [cousins])
  await looks(id)
  await leaves(post)
  await looks(id)
  must(await removeChild(meera.call, child.id))
  await looks(id)
  expect(seen).toEqual([false, false, false])
})

it('can’t be taken out or down by anybody who can’t see it yet', async () => {
  const { meera, suresh, child, cousins } = on
  must(await allowChild(meera.call, child.id, cousins))
  const id = await writes(meera.call, 'Her first step', [cousins], { forChildId: child.id })
  must(await setRole(meera.call, cousins, suresh.id, 'core'))
  const home = must(await startAlone(suresh.call, 'At home'))
  const own = must(await createChild(suresh.call, home, { ...BUJJI, name: 'Kutty' }))
  must(await allowChild(suresh.call, own.id, cousins))
  expect(await send(suresh.call, 'takeOutPost', { circleId: cousins.id, postId: id })).toEqual(NOT_FOUND)
  expect(await takeDown(suresh.call, cousins, { kind: 'post', id })).toEqual(NOT_FOUND)
})

it('reads the same in another circle than the story’s, also when an admin hides the child and shows them again', async () => {
  const { world, meera, arjun, appa, child, circle, cousins } = on
  must(await allowChild(meera.call, child.id, circle))
  await isKnownThere()
  const { thread } = must(await asks(meera.call, circle, arjun, 'Which swing?', { forChildId: child.id }))
  const story = await says(arjun.call, thread.id, 'The red one')
  must(await meera.call('confirmSpeaker', { turnId: story.id }))
  const id = await remembers([put('turn', story.id)], [circle, cousins])
  await looks(id)
  const { first } = await twoAdmins(world)
  must(await askWhoseChild(meera.call, child.id, circle, appa))
  await saysOfAll(appa.call, false)
  for (const decision of ['closed', 'open'] as const) {
    const [doubt] = must(await seeDoubts(first.call)).items
    if (!doubt) throw new Error('Expected a doubt')
    must(await decideDoubt(first.call, doubt, decision))
    await looks(id)
  }
  must(await removeChild(meera.call, child.id))
  await looks(id)
  expect(seen).toEqual([false, false, false, false])
})
