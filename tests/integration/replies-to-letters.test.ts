import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drops, watches } from '../support/calm'
import { leaveCircle, relativeIn, removeMember } from '../support/circles'
import type { Someone } from '../support/circles'
import { addToJustMe, seeJustMe } from '../support/just-me'
import { removeLetter, timelineOf, writeTo, writeToAll } from '../support/letters'
import { seeMedia, sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, replies, seeReplies, sendReply, under } from '../support/replies'
import { badPicture, block, NOT_FOUND, report } from '../support/safety'
import { childAtHome, letItBack, seeTakenDown } from '../support/taken-down'
import { deletePost } from '../support/timelines'

/** SPEC 31.30 to 31.36: a reply to a letter is there for exactly those who have the letter, in its circle. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

/** Arjun's letter, with Raman's photo under it. */
async function answered(toEveryone: boolean) {
  const { world, arjun, meera, appa, suresh, circle } = family
  const letter = must(
    await (toEveryone ? writeToAll(arjun.call, circle, 'The garden') : writeTo(arjun.call, circle, appa, 'The garden')),
  )
  await world.settle()
  await world.tick()
  const to = under('letter', letter.id)
  const photoId = await sends(world, appa.call, badPicture('the tree'), { contentType: 'image/jpeg' })
  const { id: said } = must(await sendReply(appa.call, circle, to, { mediaIds: [photoId] }))
  await world.settle()
  const seenBy = async () => {
    const names = []
    for (const [name, { call }] of Object.entries({ arjun, meera, appa, suresh })) {
      const list = await seeReplies(call, circle, to)
      const isListed = list.ok && list.data.items.some(({ id }) => id === said)
      const { ok } = await seeMedia(call, photoId)
      if (name !== 'appa') expect([name, ok]).toEqual([name, isListed])
      if (isListed) names.push(name)
    }
    return names
  }
  return { id: letter.id, to, said, photoId, seenBy }
}
type Its = Awaited<ReturnType<typeof answered>>

/** What happens, who still finds the reply under a letter to everyone, and who under one from Arjun to Raman. */
const ENDS: Record<string, [does: (its: Its) => Promise<unknown>, ofAll: string[], ofTwo: string[]]> = {
  'nothing happened': [() => Promise.resolve(), ['arjun', 'meera', 'appa'], ['arjun', 'appa']],
  'whoever wrote the letter removed it': [
    async ({ id }) => must(await removeLetter(family.arjun.call, id)),
    ['meera', 'appa'],
    ['appa'],
  ],
  'whoever replied removed the letter': [
    async ({ id }) => must(await removeLetter(family.appa.call, id)),
    ['arjun', 'meera'],
    ['arjun'],
  ],
  'whoever wrote the letter reported the reply': [
    async ({ said }) => must(await report(family.arjun.call, { kind: 'post', id: said }, 'other')),
    ['meera', 'appa'],
    ['appa'],
  ],
  'whoever wrote the letter took the reply out': [
    async ({ said }) => must(await family.arjun.call('takeOutPost', { circleId: family.circle.id, postId: said })),
    ['appa'],
    ['appa'],
  ],
  'whoever wrote the letter blocked whoever replied': [
    async () => must(await block(family.arjun.call, family.appa)),
    ['meera', 'appa'],
    ['appa'],
  ],
  'whoever replied left': [
    async () => must(await leaveCircle(family.appa.call, family.circle)),
    ['arjun', 'meera'],
    ['arjun'],
  ],
  'whoever wrote the letter was taken out of the circle': [
    async () => must(await removeMember(family.meera.call, family.circle, family.arjun.id)),
    ['meera', 'appa'],
    ['appa'],
  ],
  'the reply is deleted': [async ({ said }) => must(await deletePost(family.appa.call, said)), [], []],
}

describe.each([true, false])('under a letter, to everyone: %s', (toEveryone) => {
  it.each(Object.keys(ENDS))(
    'a reply and its photo are there for exactly those who have both, once %s',
    async (what) => {
      const its = await answered(toEveryone)
      const watched: [string, Someone][] = [
        ['arjun', family.arjun],
        ['meera', family.meera],
      ]
      const screens = []
      for (const [name, { call }] of watched)
        screens.push({ name, before: (await its.seenBy()).includes(name), hears: await watches(call) })
      const [does, ofAll, ofTwo] = ENDS[what] ?? []
      await does?.(its)
      await family.world.settle()
      const left = (toEveryone ? ofAll : ofTwo) ?? []
      expect(await its.seenBy()).toEqual(left)
      for (const { name, before, hears } of screens) {
        expect([name, drops(await hears(), its.said)]).toEqual([name, before && !left.includes(name)])
      }
    },
  )
})

it('comes back once the letter’s writer lets it back, and says so to nobody who doesn’t have the letter', async () => {
  const { arjun, meera, circle } = family
  const { said, seenBy } = await answered(false)
  must(await arjun.call('takeOutPost', { circleId: circle.id, postId: said }))
  expect(must(await seeTakenDown(meera.call)).items).toEqual([])
  const [down] = must(await seeTakenDown(arjun.call)).items
  expect(down).toMatchObject({ isReply: true, kind: 'post' })
  must(await letItBack(arjun.call, down?.id ?? ''))
  expect(await seenBy()).toEqual(['arjun', 'appa'])
})

it('is there for nobody who comes into the circle later, and brings nothing up in Just me', async () => {
  const { world, arjun, appa, circle } = family
  const { id, to } = await answered(true)
  const nila = await relativeIn(world, circle, 'Nila')
  expect(await readsUnder(nila, circle, to)).toBe('not_found')
  expect((await timelineOf(nila.call)).items.filter(({ letter }) => letter?.id === id)).toEqual([])
  must(await addToJustMe(appa.call, { kind: 'letter', id }))
  await replies(world, arjun, circle, to, 'So tall now')
  const mine = must(await seeJustMe(appa.call)).items
  expect(mine.map(({ lastReply }) => lastReply ?? null)).toEqual([null])
  expect(await sendReply(nila.call, circle, to, { text: 'Hello' })).toEqual(NOT_FOUND)
})
