import type { MemoryId } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { createChangingMemory } from '../../web/src/flows/changing-memory'
import { createPuttingIn } from '../../web/src/flows/putting-in'
import { send, setRole } from '../support/circles'
import { asks, gatheredFamily, says } from '../support/gatherings'
import type { GatheredFamily } from '../support/gatherings'
import { jpeg } from '../support/made/jpeg'
import { sends } from '../support/media'
import { changeMemory, createMemory, put, putsIn, seeMemory } from '../support/memories'
import { must } from '../support/people'
import { writes } from '../support/timelines'

/** What its owner can't open just now stays in a memory, whatever they change, and nothing tells them of it. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let family: GatheredFamily
let story: string
let photo: string
let post: string
let memoryId: string
beforeEach(async () => {
  family = await gatheredFamily()
  const { world, arjun, meera, paati, circle } = family
  must(await setRole(arjun.call, circle, meera.id, 'core'))
  // Arjun neither told it nor asked for it, so Arjun can't open it while it is hidden.
  const { thread } = must(await asks(meera.call, circle, paati, 'Which bus did you take?'))
  const told = await says(paati.call, thread.id, 'The number 12.')
  must(await meera.call('confirmSpeaker', { turnId: told.id }))
  await world.settle()
  story = told.id
  photo = await sends(world, arjun.call, jpeg(), { contentType: 'image/jpeg' })
  post = await writes(arjun.call, 'The bus stop is gone', [circle])
  const things = [put('media', photo), put('turn', story), put('post', post)]
  memoryId = must(await createMemory(arjun.call, { title: 'Rain', text: 'In July', things })).id
})
const about = () => ({ circleId: family.circle.id, turnId: story })
const hides = async () => must(await send<object>(family.meera.call, 'takeOutStory', about()))
const shows = async () => must(await send<object>(family.meera.call, 'showStoryAgain', about()))
const isIn = async () => putsIn(must(await seeMemory(family.arjun.call, memoryId))).map(({ id }) => id)
async function changing() {
  const { world, arjun } = family
  const flow = createChangingMemory({ call: arjun.call, put: world.put, memoryId: memoryId as MemoryId })
  await flow.open()
  return flow
}

it('a new title, and then a photo less: the hidden story is still in it once it is shown again', async () => {
  await hides()
  const flow = await changing()
  flow.call('The rain')
  expect(await flow.save()).toBe(true)
  expect(await isIn()).toEqual([photo, post])
  await flow.open()
  flow.takeOut(photo)
  expect(await flow.save()).toBe(true)
  flow.close()

  const seen = must(await seeMemory(family.arjun.call, memoryId))
  expect(putsIn(seen).map(({ id }) => id)).toEqual([post])
  expect(JSON.stringify(seen)).not.toContain(story)
  expect(seen.title).toBe('The rain')
  await shows()
  expect(await isIn()).toEqual([story, post])
})

it('hidden or shown again while the page is open, it stays as well', async () => {
  const flow = await changing()
  await hides()
  flow.takeOut(photo)
  expect(await flow.save()).toBe(true)
  await flow.open()
  await shows()
  flow.takeOut(post)
  expect(await flow.save()).toBe(true)
  flow.close()
  expect(await isIn()).toEqual([story])
})

it('so it does when something else is put into the memory', async () => {
  await hides()
  const flow = createPuttingIn(family.arjun.call, { kind: 'turn', id: family.storyId })
  await flow.open()
  await flow.into(memoryId as MemoryId)
  flow.close()
  await shows()
  expect(await isIn()).toEqual([photo, story, post, family.storyId])
})

it('an answer says the same whether or not something hidden stays in it', async () => {
  const { arjun } = family
  await hides()
  const other = must(await createMemory(arjun.call, { title: 'Rain', text: 'In July', things: [put('post', post)] }))
  const change = async (id: string) => {
    const { changedAt } = must(await seeMemory(arjun.call, id))
    const next = { title: 'Rain', text: null, happened: null, things: [put('post', post)], changedAt }
    return { ...must(await changeMemory(arjun.call, id, next)), id: null, createdAt: null, changedAt: null }
  }
  expect(await change(memoryId)).toEqual(await change(other.id))
})

it('what they can open and take out is gone, as before', async () => {
  const flow = await changing()
  flow.takeOut(story)
  expect(await flow.save()).toBe(true)
  flow.close()
  expect(await isIn()).toEqual([photo, post])
})
