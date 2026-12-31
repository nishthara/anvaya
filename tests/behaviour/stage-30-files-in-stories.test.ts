import { beforeEach, expect, it, vi } from 'vitest'
import type { Turn } from '@anvaya/shared'
import { relativeIn, removeMember } from '../support/circles'
import type { Someone } from '../support/circles'
import { brings } from '../support/files-in-stories'
import { asks, says } from '../support/gatherings'
import { sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { createTell } from '../../web/src/flows/tell'
import { createMemoryDrafts } from '../support/drafts'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { must } from '../support/people'
import { badPicture, decide, onlyCase, twoAdmins } from '../support/safety'
import { createPost } from '../support/timelines'
import { askAdmins, childAtHome, letItBack, seeTakenDown, takeDown } from '../support/taken-down'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
let kavya: Someone
beforeEach(async () => {
  family = await childAtHome()
  kavya = await relativeIn(family.world, family.circle, 'Kavya')
})

const turn = (id: string) => ({ kind: 'turn' as const, id })
const seenBy = async ({ call }: Someone, threadId: string): Promise<Turn[]> => {
  const seen = await call('seeThread', { threadId })
  return seen.ok ? seen.data.turns : []
}
const reads = async (who: Someone, threadId: string) => (await seenBy(who, threadId)).map(({ text }) => text)

/** Arjun asks, and Appa tells with the photo of the swing. Then the circle can hear it. */
async function told() {
  const { world, arjun, appa, circle } = family
  const { thread } = must(await asks(arjun.call, circle, appa, 'What did we play?'))
  const { id } = await onTheSwing(thread.id, 'On the swing.')
  must(await arjun.call('confirmSpeaker', { turnId: id }))
  await world.settle()
  return { threadId: thread.id, id }
}
async function onTheSwing(threadId: string, words: string): Promise<Turn> {
  const { world, appa } = family
  await brings(world, await sends(world, appa.call, badPicture('the swing'), { contentType: 'image/jpeg' }))
  const said = await says(appa.call, threadId, words)
  await world.settle()
  return said
}

it('30.28 A parent’s "Not right for my child" takes the whole answer out for everybody but whoever told it, also for whoever asked. Hiding a story is something else: whoever runs the circle does it, and whoever asked and whoever told it still hear it.', async () => {
  const { arjun, meera, appa, circle } = family
  const out = await told()
  must(await takeDown(meera.call, circle, turn(out.id)))
  expect(await reads(appa, out.threadId)).toContain('On the swing.')
  for (const who of [arjun, kavya, meera]) expect(await reads(who, out.threadId)).not.toContain('On the swing.')

  must(await letItBack(meera.call, must(await seeTakenDown(meera.call)).items[0]?.id ?? ''))
  expect(await reads(kavya, out.threadId)).toContain('On the swing.')
  must(await arjun.call('takeOutStory', { circleId: circle.id, turnId: out.id }))
  for (const who of [arjun, appa]) expect(await reads(who, out.threadId)).toContain('On the swing.')
  expect(await reads(kavya, out.threadId)).not.toContain('On the swing.')
})

it('30.29 What the same person sent with the same photo while the first was out needs a yes of its own. When whoever took the first one out can’t hear it, it isn’t in their list, and only an admin can let it back.', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { threadId, id } = await told()
  must(await takeDown(meera.call, circle, turn(id)))
  // For Arjun alone, until he has said whose voice it is.
  const { thread } = must(await asks(arjun.call, circle, appa, 'And in the rain?'))
  const between = await onTheSwing(thread.id, 'On the swing too.')
  must(await letItBack(meera.call, must(await seeTakenDown(meera.call)).items[0]?.id ?? ''))
  expect(await reads(kavya, threadId)).toContain('On the swing.')
  expect(await reads(arjun, thread.id)).toEqual(['And in the rain?'])
  expect(must(await seeTakenDown(meera.call)).items).toEqual([])

  const { first } = await twoAdmins(world)
  const mine = (await seenBy(appa, thread.id)).find((one) => one.id === between.id)
  must(await askAdmins(appa.call, mine?.takenDown?.[0]?.id ?? ''))
  must(await decide(first.call, (await onlyCase(first.call)).id, 'open'))
  expect(await reads(arjun, thread.id)).toContain('On the swing too.')
})

it('30.30 When a question goes while somebody is answering it, their recording stays on their phone, for them alone. They read the same, whatever the reason.', async () => {
  const { world, arjun, meera, appa, circle } = family
  const photo = () => sends(world, arjun.call, badPicture('the swing'), { contentType: 'image/jpeg' })
  /** On Appa's phone, where the question goes while he talks. */
  const talksWhile = async (goes: () => Promise<unknown>) => {
    await brings(world, await photo())
    const { thread } = must(await asks(arjun.call, circle, appa, 'Who is this?'))
    await world.settle()
    const drafts = createMemoryDrafts()
    const opens = async ({ call }: Someone) => {
      const flow = createTell({
        ...{ call, threadId: thread.id, drafts, typed: createMemoryDrafts() },
        ...{ put: () => Promise.resolve(true), listen: fakeMicrophone().listen, sound: () => fakeSound() },
      })
      await flow.open()
      return flow
    }
    const his = await opens(appa)
    await his.record()
    await goes()
    // Shorter than a second is taken for a slip of the finger.
    await new Promise((resolve) => setTimeout(resolve, 1200))
    await his.stop()
    his.close()
    return { again: (await opens(appa)).now(), others: (await opens(kavya)).now() }
  }
  const post = { text: null, circleIds: [circle.id] }
  const { id } = must(await createPost(arjun.call, { ...post, mediaIds: [await photo()] }))
  // Meera can't hear a question to Appa, but its photo is in the post too.
  const out = await talksWhile(async () => must(await takeDown(meera.call, circle, { kind: 'post', id })))
  must(await letItBack(meera.call, must(await seeTakenDown(meera.call)).items[0]?.id ?? ''))
  const left = await talksWhile(async () => must(await removeMember(arjun.call, circle, appa.id)))
  for (const { again, others } of [out, left]) {
    expect(again).toMatchObject({ show: 'closed', recorder: { is: 'recorded' } })
    expect(others).not.toHaveProperty('recorder')
  }
  expect(left.again).toEqual(out.again)
})
