import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watches } from '../support/calm'
import { setRole } from '../support/circles'
import { sends } from '../support/media'
import { bothParents } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture, decide, NOT_FOUND, onlyCase, startAdmin, twoAdmins } from '../support/safety'
import {
  askAdmins,
  askForItBack,
  childAtHome,
  herPicture,
  letItBack,
  onlyDown,
  seeTakenDown,
  takeDown,
} from '../support/taken-down'
import type { MaybeDown, What } from '../support/taken-down'
import { seePost, seesIn, sharePost, writes } from '../support/timelines'
import type { Post } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

const refused = (error: string) => ({ ok: false, error })
const DOWN = refused('taken_out')
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
/** The same picture, sent once more. */
const picture = (seen = 'the garden') =>
  sends(family.world, family.arjun.call, badPicture(seen), { contentType: 'image/jpeg' })

describe('30.15 taken out by whoever runs the circle', () => {
  const takeOut = async (who: TwoCircles['meera'], { id: circleId }: { id: string }, { id: postId }: What) =>
    who.call('takeOutPost', { circleId, postId })

  it('reads the same, in every answer and on open screens, so nobody learns that there is a child', async () => {
    const { world, arjun, meera, appa, circle } = family
    const [first, second] = [await herPicture(family), await herPicture(family, 'the rain')]
    const hears = await watches(arjun.call)
    const heard = async () => {
      const { startAnew, gone, hasNew } = await hears()
      return { startAnew, gone: gone.length, hasNew }
    }
    const both = async (one: (what: What) => Promise<unknown>) => {
      expect(await one(first)).toEqual(await one(second))
    }
    must(await takeDown(meera.call, circle, first))
    const once = await heard()
    must(await takeOut(meera, circle, second))
    expect(await heard()).toEqual(once)

    const reads = async (what: What) => {
      const { media, createdAt, takenDown = [], ...post } = must(await seePost(arjun.call, what.id)) as Post & MaybeDown
      const lines = takenDown.map((line) => ({ ...line, id: '' }))
      return { ...post, id: '', files: media.length, isDated: createdAt !== null, lines }
    }
    await both(reads)
    expect((await reads(second)).lines).toHaveLength(1)
    expect(JSON.stringify(await reads(first))).not.toMatch(/parent|child|guardian/i)
    await both(({ id }) => sharePost(arjun.call, id, circle))
    expect(await sharePost(arjun.call, second.id, circle)).toEqual(DOWN)
    const anew = [await picture(), await picture('the rain')]
    const again = []
    for (const file of anew) again.push(await writes(arjun.call, 'Once more', [circle], { mediaIds: [file] }))
    await world.settle()
    const [one = '', other = ''] = again
    expect(await reads({ kind: 'post', id: one })).toEqual(await reads({ kind: 'post', id: other }))
    expect(await seesIn(appa.call, circle)).toEqual([])

    for (const ask of [askForItBack, askAdmins]) {
      await both(async (what) => ask(arjun.call, (await onlyDown(arjun.call, what)).id))
      await both(reads)
    }
    const mine = must(await seeTakenDown(meera.call)).items
    expect(mine).toMatchObject([{ isAskedFor: true }, { isAskedFor: true }])
    for (const { id } of mine) must(await letItBack(meera.call, id))
    await both(reads)
    await both(({ id }) => sharePost(arjun.call, id, circle))
  })

  it('an admin’s yes to that stops no parent', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { first } = await twoAdmins(world)
    const post = await herPicture(family)
    must(await setRole(arjun.call, circle, appa.id, 'core'))
    must(await takeOut(appa, circle, post))
    must(await askAdmins(arjun.call, (await onlyDown(arjun.call, post)).id))
    const { id, why } = await onlyCase(first.call)
    expect(why).toBe('taken_down')
    must(await decide(first.call, id, 'open'))
    must(await sharePost(arjun.call, post.id, circle))
    must(await takeDown(meera.call, circle, post))
    must(await letItBack(meera.call, must(await seeTakenDown(meera.call)).items[0]?.id ?? ''))
    must(await sharePost(arjun.call, post.id, circle))
    // And whoever runs the circle can take it out as often as they need to.
    must(await takeOut(appa, circle, post))
  })

  it('the other parent of their children can decide it, but not whoever took it out', async () => {
    const { world, arjun, meera, appa, circle } = family
    await bothParents(family, [circle])
    const post = { kind: 'post', id: await writes(appa.call, 'At the beach', [circle]) } as const
    await world.settle()
    must(await takeOut(meera, circle, post))
    must(await askAdmins(appa.call, (await onlyDown(appa.call, post)).id))
    world.change({ admins: [arjun.id, meera.id] })
    for (const { call } of [arjun, meera]) must(await startAdmin(call))
    const { id } = await onlyCase(meera.call)
    expect(await decide(meera.call, id, 'open')).toEqual(refused('not_yours_to_decide'))
    must(await decide(arjun.call, id, 'open'))
  })

  it('they let it back only while they run the circle', async () => {
    const { arjun, meera, circle } = family
    const post = await herPicture(family)
    must(await takeOut(meera, circle, post))
    const { id } = await onlyDown(arjun.call, post)
    must(await setRole(arjun.call, circle, meera.id, 'member'))
    expect(must(await seeTakenDown(meera.call)).items).toEqual([])
    expect(await letItBack(meera.call, id)).toEqual(NOT_FOUND)
    must(await setRole(arjun.call, circle, meera.id, 'core'))
    must(await letItBack(meera.call, id))
  })
})
