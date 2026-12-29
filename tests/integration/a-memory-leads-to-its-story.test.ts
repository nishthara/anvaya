import { beforeEach, expect, it, vi } from 'vitest'
import { openView } from '../support/children'
import { relativeIn, send, setRole, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { asks, gatheredFamily, says } from '../support/gatherings'
import type { GatheredFamily } from '../support/gatherings'
import { createMemory, memoriesOf, put, seeCircleMemories, seeMemories, seeMemory } from '../support/memories'
import type { MemoryCard, Put } from '../support/memories'
import { allowChild, BUJJI, twoCircles } from '../support/parents'
import { must } from '../support/people'
import { BAD } from '../support/safety'
import { seeCircleTimeline, seeTimeline, writes } from '../support/timelines'
import { createChild } from '../support/children'

/** SPEC 15.6. `threadId` is the conversation of the first story in a memory that whoever looks can hear, and nothing else. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let family: GatheredFamily
let post: Put
beforeEach(async () => {
  family = await gatheredFamily()
  post = put('post', await writes(family.arjun.call, 'The bus stop', [family.circle]))
})

const gathers = async ({ call }: Someone, things: Put[], circles = [family.circle]) => {
  const circleIds = circles.map(({ id }) => id)
  const { id } = must(await createMemory(call, { title: 'Rain', things, circleIds }))
  await family.world.settle()
  return id
}
/** What its page says, which is the same in every list where they find it. */
async function leadsTo({ call }: Someone, id: string): Promise<string | null> {
  const seen = must(await seeMemory(call, id))
  const lists = [
    must(await seeCircleMemories(call, family.circle)).items,
    must(await seeMemories(call)).items,
    ...[must(await seeTimeline(call)), must(await seeCircleTimeline(call, family.circle))].map((page) =>
      memoriesOf(page).flatMap(({ memory }) => (memory ? [memory] : [])),
    ),
  ]
  const cards = lists.flat().filter((card: MemoryCard) => card.id === id)
  expect(cards.length).toBeGreaterThan(0)
  for (const card of cards) expect(card.threadId).toBe(seen.threadId)
  // Never one that they couldn't open, nor one that isn't shown to them in there.
  const shown = seen.things.flatMap(({ turn }) => (turn ? [turn.threadId] : []))
  expect(seen.threadId).toBe(shown[0] ?? null)
  if (seen.threadId !== null) must(await send(call, 'seeThread', { threadId: seen.threadId }))
  return seen.threadId
}
/** Appa tells something to Meera, who asked. The rest hear it once she says that it was him. */
async function tellsMeera(text = 'The number 12.', isConfirmed = true) {
  const { world, meera, appa, circle } = family
  const { thread } = must(await asks(meera.call, circle, appa, 'Which bus?'))
  const story = await says(appa.call, thread.id, text)
  await world.settle()
  if (isConfirmed) must(await meera.call('confirmSpeaker', { turnId: story.id }))
  return { threadId: thread.id, story: put('turn', story.id), turnId: story.id }
}

it('a story in a circle: everybody there is led to it, always the first by its place', async () => {
  const { arjun, meera, paati, threadId, storyId } = family
  const other = await tellsMeera()
  const id = await gathers(arjun, [post, put('turn', storyId), other.story])
  for (const one of [arjun, meera, paati]) expect(await leadsTo(one, id)).toBe(threadId)
  const turned = await gathers(arjun, [other.story, post, put('turn', storyId)])
  for (const one of [arjun, meera, paati]) expect(await leadsTo(one, turned)).toBe(other.threadId)
})

it('without a story there is nothing to lead to', async () => {
  const { arjun, meera } = family
  for (const things of [[], [post]]) {
    const id = await gathers(arjun, things)
    for (const one of [arjun, meera]) expect(await leadsTo(one, id)).toBeNull()
  }
})

it('one that waits for its speaker is there only for the two talking, and nobody else reads that it is', async () => {
  const { arjun, meera, appa, paati, circle, threadId, storyId } = family
  const waits = await tellsMeera('Between us', false)
  const id = await gathers(meera, [waits.story, put('turn', storyId)])
  for (const one of [meera, appa]) expect(await leadsTo(one, id)).toBe(waits.threadId)
  for (const one of [arjun, paati]) {
    expect(await leadsTo(one, id)).toBe(threadId)
    const all = [must(await seeMemory(one.call, id)), must(await seeCircleTimeline(one.call, circle))]
    expect(JSON.stringify(all)).not.toContain(waits.threadId)
  }
  const alone = await gathers(meera, [waits.story])
  for (const one of [arjun, paati]) expect(await leadsTo(one, alone)).toBeNull()
  must(await meera.call('confirmSpeaker', { turnId: waits.turnId }))
  for (const one of [arjun, paati]) expect(await leadsTo(one, alone)).toBe(waits.threadId)
})

it('one that was taken out of its circle leads nobody there, and leads them again once it is shown', async () => {
  const { arjun, meera, paati, circle } = family
  must(await setRole(arjun.call, circle, meera.id, 'core'))
  const { threadId, story, turnId } = await tellsMeera()
  const id = await gathers(paati, [post, story])
  expect(await leadsTo(arjun, id)).toBe(threadId)
  must(await send<object>(meera.call, 'takeOutStory', { circleId: circle.id, turnId }))
  // Paati, who made the memory, can't hear it either, so in there it is gone for everybody.
  for (const one of [paati, arjun, meera]) expect(await leadsTo(one, id)).toBeNull()
  must(await send<object>(meera.call, 'showStoryAgain', { circleId: circle.id, turnId }))
  for (const one of [paati, arjun, meera]) expect(await leadsTo(one, id)).toBe(threadId)
})

it('one that a check closed is there only for whoever told it', async () => {
  const { arjun, meera, appa } = family
  const { thread } = must(await asks(meera.call, family.circle, appa, 'Which bus?'))
  const { id: turnId } = await says(appa.call, thread.id, `The number 12 ${BAD}`)
  await family.world.settle()
  const id = await gathers(appa, [put('turn', turnId)])
  expect(await leadsTo(appa, id)).toBe(thread.id)
  for (const one of [arjun, meera]) expect(await leadsTo(one, id)).toBeNull()
})

it('somebody from another circle, who can’t hear it, is led to the next one that they can, or nowhere', async () => {
  const { world, arjun, threadId, storyId } = family
  const cousins = must(await startAlone(arjun.call, 'Cousins'))
  const kavya = await relativeIn(world, cousins, 'Kavya')
  const { thread } = must(await asks(arjun.call, cousins, kavya, 'Who won?'))
  const theirs = await says(kavya.call, thread.id, 'We did')
  must(await arjun.call('confirmSpeaker', { turnId: theirs.id }))
  await world.settle()
  const both = await gathers(arjun, [put('turn', storyId), put('turn', theirs.id)], [cousins])
  const one = await gathers(arjun, [put('turn', storyId)], [cousins])
  expect(must(await seeMemory(arjun.call, both)).threadId).toBe(threadId)
  expect(must(await seeMemory(kavya.call, both))).toMatchObject({ threadId: thread.id, someForOthers: true })
  expect(must(await seeMemory(kavya.call, one))).toMatchObject({ threadId: null, someForOthers: true })
  expect(JSON.stringify(must(await seeCircleMemories(kavya.call, cousins)))).not.toContain(threadId)
})

it('one that was asked for a child says nothing to somebody new, who may not know of the child', async () => {
  const on = await twoCircles()
  const { world, meera, suresh, cousins, child } = on
  must(await allowChild(meera.call, child.id, cousins))
  const { thread } = must(await asks(meera.call, cousins, suresh, 'Which swing?', { forChildId: child.id }))
  const { id: turnId } = await says(suresh.call, thread.id, 'The red one')
  must(await meera.call('confirmSpeaker', { turnId }))
  const make = async (things: Put[]) =>
    must(await createMemory(meera.call, { title: 'Our year', things, circleIds: [cousins.id] })).id
  const [id, empty] = [await make([put('turn', turnId)]), await make([])]
  const ravi = await relativeIn(world, cousins, 'Ravi')
  await world.settle()
  await world.tick()
  expect(must(await seeMemory(suresh.call, id)).threadId).toBe(thread.id)
  const same = { id: null, createdAt: null }
  const seen = { ...must(await seeMemory(ravi.call, id)), ...same }
  expect(seen).toEqual({ ...must(await seeMemory(ravi.call, empty)), ...same })
  expect(seen).toMatchObject({ threadId: null, someForOthers: false })
})

it('a phone that is open for a child reads no memory, and so no conversation', async () => {
  const { arjun, circle, storyId } = family
  const id = await gathers(arjun, [put('turn', storyId)])
  const child = must(await createChild(arjun.call, circle, { ...BUJJI }))
  must(await openView(arjun.call, child.id))
  expect(await seeMemory(arjun.call, id)).toEqual({ ok: false, error: 'child_view_open' })
  expect(await seeMemories(arjun.call)).toEqual({ ok: false, error: 'child_view_open' })
})
