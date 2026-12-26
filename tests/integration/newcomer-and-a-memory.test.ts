import { beforeEach, describe, expect, it, vi } from 'vitest'
import { removeChild } from '../support/children'
import { relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { asks, says } from '../support/gatherings'
import { sendLetter } from '../support/letters'
import { createMemory, put, seeMemory } from '../support/memories'
import type { Put } from '../support/memories'
import { allowChild, letsAllSee, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { writes } from '../support/timelines'

/** SPEC 30.20 in a memory: "There is more in it that isn't open to you" must not tell somebody new of a child. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

let on: TwoCircles
let ravi: Someone
beforeEach(async () => {
  on = await twoCircles()
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
})

/** What Meera made for her child, before Ravi came and after. */
const MADE: Record<string, () => Promise<Put>> = {
  'a post': async () =>
    put('post', await writes(on.meera.call, 'Her first step', [on.cousins], { forChildId: on.child.id })),
  'a story': async () => {
    const { meera, suresh, cousins, child } = on
    const { thread } = must(await asks(meera.call, cousins, suresh, 'Which swing?', { forChildId: child.id }))
    const story = await says(suresh.call, thread.id, 'The red one')
    must(await meera.call('confirmSpeaker', { turnId: story.id }))
    return put('turn', story.id)
  },
  'a letter': async () => {
    const letter = { to: 'everyone' as const, text: 'Dear all', forChildId: on.child.id }
    return put('letter', must(await sendLetter(on.meera.call, on.cousins, letter)).id)
  },
}
async function remembers(things: Put[]): Promise<string> {
  const { id } = must(await createMemory(on.meera.call, { title: 'Our year', things, circleIds: [on.cousins.id] }))
  await on.world.settle()
  await on.world.tick()
  return id
}
const comes = async () => {
  ravi = await relativeIn(on.world, on.cousins, 'Ravi')
}
const looks = async ({ call }: Someone, id: string) => {
  const { things, someForOthers } = must(await seeMemory(call, id))
  return { count: things.length, someForOthers }
}

describe.each(Object.entries(MADE))('%s for a child', (_what, made) => {
  it.each(['before', 'after'])('gives nothing away to somebody new, made %s they came', async (when) => {
    if (when === 'after') await comes()
    const thing = await made()
    if (when === 'before') await comes()
    const id = await remembers([thing])
    expect(await looks(ravi, id)).toEqual({ count: 0, someForOthers: false })
    expect(await looks(on.suresh, id)).toEqual({ count: 1, someForOthers: false })
  })

  it('leaves the sentence where something else is private', async () => {
    const thing = await made()
    await comes()
    const id = await remembers([thing, put('post', await writes(on.meera.call, 'Only mine', []))])
    expect(await looks(ravi, id)).toEqual({ count: 0, someForOthers: true })
  })
})

it('gives nothing away either once the child isn’t there any more, and shows what the parent lets them see', async () => {
  const post = await MADE['a post']?.()
  if (!post) throw new Error('No post')
  await comes()
  const id = await remembers([post])
  const kavya = await relativeIn(on.world, on.cousins, 'Kavya')
  await letsAllSee(on.meera.call, on.child.id)
  expect(await looks(kavya, id)).toEqual({ count: 1, someForOthers: false })
  const later = await relativeIn(on.world, on.cousins, 'Latha')
  must(await removeChild(on.meera.call, on.child.id))
  expect(await looks(later, id)).toEqual({ count: 0, someForOthers: false })
})
