import type { MemoryId } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createPuttingIn } from '../../web/src/flows/putting-in'
import type { CanBePutIn } from '../../web/src/flows/putting-in'
import { gatheredFamily } from '../support/gatherings'
import type { GatheredFamily } from '../support/gatherings'
import { changeMemory, createMemory, put, seeMemory, shareMemory } from '../support/memories'
import { must } from '../support/people'
import { block } from '../support/safety'
import { writes } from '../support/timelines'

/** "Put it into a memory", with the real backend behind it. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let family: GatheredFamily
let first: string
let memoryId: string
beforeEach(async () => {
  family = await gatheredFamily()
  const { arjun, circle } = family
  first = await writes(arjun.call, 'The beach', [circle])
  const about = { title: 'Rain', text: 'Always in July', happened: { year: 1996 }, things: [put('post', first)] }
  memoryId = must(await createMemory(arjun.call, about)).id
})
async function opened(call: Call, what: CanBePutIn) {
  const flow = createPuttingIn(call, what)
  await flow.open()
  const seen = () => {
    const now = flow.now()
    if (now.show !== 'ready') throw new Error(`It shows ${now.show}`)
    return now.data
  }
  return { flow, seen }
}
const story = (): CanBePutIn => ({ kind: 'turn', id: family.storyId })
const thingsIn = async (call: Call, id: string) => must(await seeMemory(call, id)).things.map((one) => one.id)

it('goes beside what is in a memory already, and changes nothing else', async () => {
  const { arjun, storyId } = family
  const { flow, seen } = await opened(arjun.call, story())
  expect(seen().memories).toEqual([{ id: memoryId, title: 'Rain', who: { is: 'only_me', circles: [] } }])
  await flow.into(memoryId as MemoryId)
  expect(seen()).toMatchObject({ isIn: { id: memoryId, title: 'Rain' }, trouble: null, doing: 'nothing' })
  expect(must(await seeMemory(arjun.call, memoryId))).toMatchObject({
    ...{ title: 'Rain', text: 'Always in July', happened: { year: 1996 } },
  })
  expect(await thingsIn(arjun.call, memoryId)).toEqual([first, storyId])
  flow.close()

  const again = await opened(arjun.call, story())
  await again.flow.into(memoryId as MemoryId)
  expect(again.seen().isIn).not.toBeNull()
  expect(await thingsIn(arjun.call, memoryId)).toEqual([first, storyId])
  again.flow.close()
})

it('begins a new one for themselves alone', async () => {
  const { arjun, storyId } = family
  const { flow, seen } = await opened(arjun.call, story())
  flow.call(' Appa’s stories ')
  await flow.asNew()
  const id = seen().isIn?.id ?? ''
  expect(must(await seeMemory(arjun.call, id))).toMatchObject({ title: 'Appa’s stories', circles: [] })
  expect(await thingsIn(arjun.call, id)).toEqual([storyId])
  flow.close()
})

it('takes what changed at the same moment along', async () => {
  const { arjun, storyId } = family
  const { flow, seen } = await opened(arjun.call, story())
  const other = await writes(arjun.call, 'The towels')
  let isFirst = true
  const slow: Call = async (name, input) => {
    if (name === 'changeMemory' && isFirst) {
      isFirst = false
      must(
        await changeMemory(arjun.call, memoryId, { title: 'Rain', things: [put('post', first), put('post', other)] }),
      )
    }
    return arjun.call(name, input)
  }
  flow.close()
  const late = await opened(slow, story())
  await late.flow.into(memoryId as MemoryId)
  expect(late.seen()).toMatchObject({ trouble: null })
  expect(await thingsIn(arjun.call, memoryId)).toEqual([first, other, storyId])
  expect(seen().isIn).toBeNull()
  late.flow.close()
})

it('shows it to nobody new, and leaves out what somebody may not see', async () => {
  const { arjun, meera, appa, circle, storyId } = family
  must(await shareMemory(arjun.call, memoryId, circle))
  await family.world.settle()
  must(await block(meera.call, appa))
  const { flow, seen } = await opened(arjun.call, story())
  expect(seen().memories[0]?.who).toEqual({ is: 'shared', circles: [circle.name] })
  await flow.into(memoryId as MemoryId)
  await family.world.settle()
  expect(await thingsIn(meera.call, memoryId)).toEqual([first])
  expect(await thingsIn(family.paati.call, memoryId)).toEqual([first, storyId])
  flow.close()
})

it('something they can’t open goes nowhere', async () => {
  const { arjun, meera, circle } = family
  const hers = await writes(meera.call, 'Only mine')
  const { flow, seen } = await opened(arjun.call, { kind: 'post', id: hers })
  await flow.into(memoryId as MemoryId)
  expect(seen()).toMatchObject({ isIn: null, trouble: 'failed' })
  flow.call('Hers')
  await flow.asNew()
  expect(seen()).toMatchObject({ isIn: null, trouble: 'failed' })
  expect(await thingsIn(arjun.call, memoryId)).toEqual([first])
  expect(circle.id).toBeTruthy()
  flow.close()
})
