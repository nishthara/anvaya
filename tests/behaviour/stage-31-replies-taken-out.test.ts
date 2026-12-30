import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drops, watches } from '../support/calm'
import { leaveCircle, PASSWORD } from '../support/circles'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { createMemory } from '../support/memories'
import { readsUnder, replies, seeReplies, sendReply, under } from '../support/replies'
import { casesOf, decide, NOT_FOUND, onlyCase, report, twoAdmins } from '../support/safety'
import { askAdmins, childAtHome, letItBack, seeTakenDown, takeDown } from '../support/taken-down'
import { seePost, writes } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/** Arjun and Meera run the family's circle, where Raman is too. Arjun is also with Suresh in Meera's other one. */
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

/** Arjun's words, in both circles. */
async function garden() {
  const { world, arjun, circle, cousins } = family
  const id = await writes(arjun.call, 'The garden', [circle, cousins])
  await world.settle()
  return { id, to: under('post', id) }
}

const refused = (error: string) => ({ ok: false, error })

describe('31 replies that somebody takes out or reports', () => {
  it('31.8 whoever runs the circle can take one out, and the same one is there again once it is let back', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { to } = await garden()
    const said = await replies(world, appa, circle, to, 'Lovely')
    await replies(world, appa, circle, to, 'And big')
    const [school, sea] = [(await garden()).to, (await garden()).to]
    await replies(world, appa, circle, school, 'Lovely')
    const own = await writes(appa.call, 'Lovely', [circle])
    const takeOut = (who: TwoCircles['meera']) => who.call('takeOutPost', { circleId: circle.id, postId: said })
    expect(await takeOut(appa)).toEqual(NOT_FOUND)
    const hears = await watches(arjun.call)
    must(await takeOut(meera))
    expect(drops(await hears(), said)).toBe(true)
    expect(await readsUnder(arjun, circle, to)).toEqual(['And big'])
    const lines = async () =>
      must(await seeReplies(appa.call, circle, to)).items.map(({ takenDown }) => takenDown?.length)
    expect(await lines()).toEqual([1, undefined])
    // The same words anew are refused there. Anywhere else they stay, also when the first is let back.
    expect(await sendReply(appa.call, circle, to, { text: 'Lovely' })).toEqual(refused('taken_out'))
    expect(await lines()).toEqual([1, undefined])
    await replies(world, appa, circle, sea, 'Lovely')
    const others = async () => [
      await readsUnder(arjun, circle, school),
      await readsUnder(arjun, circle, sea),
      (await seePost(arjun.call, own)).ok,
      must(await seePost(appa.call, own)).circles?.length,
    ]
    expect(await others()).toEqual([['Lovely'], ['Lovely'], true, 1])
    const [down] = must(await seeTakenDown(meera.call)).items
    must(await letItBack(meera.call, down?.id ?? ''))
    expect(await readsUnder(arjun, circle, to)).toEqual(['Lovely', 'And big'])
    expect(await lines()).toEqual([undefined, undefined])
    expect(await others()).toEqual([['Lovely'], ['Lovely'], true, 1])
    // Nor does a post that is taken out take a reply with it, or refuse one.
    must(await takeDown(meera.call, circle, { kind: 'post', id: own }))
    await replies(world, appa, circle, sea, 'Lovely')
    expect((await others()).slice(0, 3)).toEqual([['Lovely'], ['Lovely', 'Lovely'], false])
  })

  it('31.13 the admins’ yes brings one back that was taken out, and an admin in the circle can decide about a report, but no parent of the child above', async () => {
    const { world, meera, arjun, appa, circle, child } = family
    const { first, second } = await twoAdmins(world)
    const { to } = await garden()
    const said = await replies(world, appa, circle, to, 'Lovely')
    must(await takeDown(meera.call, circle, { kind: 'post', id: said }))
    expect(await readsUnder(arjun, circle, to)).toEqual([])
    const line = must(await seeReplies(appa.call, circle, to)).items[0]?.takenDown?.[0]
    must(await askAdmins(appa.call, line?.id ?? ''))
    must(await decide(first.call, (await onlyCase(first.call)).id, 'open'))
    expect(await readsUnder(arjun, circle, to)).toEqual(['Lovely'])

    const hers = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
    const things = [{ kind: 'post', id: hers }]
    const withHer = must(await createMemory(meera.call, { title: 'Spring', circleIds: [circle.id], things })).id
    await world.settle()
    const isIn = [to, under('post', hers), under('memory', withHer)]
    for (const [at, words] of [
      [isIn[0], 'Just you wait'],
      [isIn[1], 'Wait for tonight'],
      [isIn[2], 'Wait until tomorrow'],
    ] as const) {
      const threat = await replies(world, appa, circle, at ?? to, words)
      must(await report(arjun.call, { kind: 'post', id: threat }, 'threats'))
    }
    world.change({ admins: [meera.id, second.id] })
    must(await meera.call('startAdmin', { proof: { password: PASSWORD } }))
    const may = async (who: TwoCircles['meera']) => (await casesOf(who.call)).map(({ mayDecide }) => mayDecide)
    expect((await casesOf(second.call)).map(({ replyTo }) => replyTo).toSorted()).toEqual(['memory', 'post', 'post'])
    expect(await may(second)).toEqual([true, true, true])
    expect((await may(meera)).toSorted()).toEqual([false, false, true])
    must(await leaveCircle(meera.call, circle))
    expect((await may(meera)).filter(Boolean)).toHaveLength(1)
  })
})
