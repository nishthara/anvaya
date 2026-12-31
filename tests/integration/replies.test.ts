import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drops, WAIT, waitIsOver, watches } from '../support/calm'
import { leaveCircle, PASSWORD, removeMember } from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeCircle } from '../support/closing'
import { seeMedia, sends } from '../support/media'
import { createMemory, unshareMemory } from '../support/memories'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, replies, seeReplies, sendReply, speaks, under } from '../support/replies'
import { badPicture, block, holdBack, NOT_FOUND, report } from '../support/safety'
import { childAtHome, letItBack, seeTakenDown, takeDown } from '../support/taken-down'
import { deletePost, unsharePost, writes } from '../support/timelines'

/** SPEC 31: a reply is there for exactly those who are in its circle and see there what it stands under. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const isKept = async (id: string) =>
  (await family.world.db.query('select 1 from post where id = $1', [id])).rows.length > 0

const KINDS = ['post', 'memory'] as const
/** Something of Arjun's in both circles, with Meera's recording and photo under it in the first. */
async function answered(kind: (typeof KINDS)[number]) {
  const { world, arjun, meera, circle, cousins } = family
  const id =
    kind === 'post'
      ? await writes(arjun.call, 'The garden', [circle, cousins])
      : must(await createMemory(arjun.call, { title: 'The garden', circleIds: [circle.id, cousins.id] })).id
  await world.settle()
  const to = under(kind, id)
  const recordingId = await speaks(world, meera)
  const photoId = await sends(world, meera.call, badPicture('the garden'), { contentType: 'image/jpeg' })
  const { id: said } = must(await sendReply(meera.call, circle, to, { recordingId, mediaIds: [photoId] }))
  await world.settle()
  /** Who finds it, in the list and by its files. The files of whoever sent it are always theirs. */
  const seenBy = async () => {
    const all: [string, Someone][] = [
      ['Arjun', arjun],
      ['Meera', meera],
      ['Appa', family.appa],
      ['Suresh', family.suresh],
    ]
    const names = []
    for (const [name, { call }] of all) {
      const list = await seeReplies(call, circle, to)
      const isListed = list.ok && list.data.items.some((one) => one.id === said)
      const opens = []
      for (const file of [recordingId, photoId]) opens.push((await seeMedia(call, file)).ok)
      if (name !== 'Meera') expect([name, opens]).toEqual([name, [isListed, isListed]])
      if (isListed) names.push(name)
    }
    return names
  }
  return { id, to, said, recordingId, seenBy }
}

describe.each(KINDS)('under a %s', (kind) => {
  it('is seen by exactly the others in that circle, by its list and by the addresses of its recording and its photo', async () => {
    const { seenBy } = await answered(kind)
    expect(await seenBy()).toEqual(['Arjun', 'Meera', 'Appa'])
  })

  const ENDS: Record<string, (its: Awaited<ReturnType<typeof answered>>) => Promise<string[]>> = {
    'its thing isn’t in the circle any more': async ({ id }) => {
      const { arjun, circle } = family
      must(await (kind === 'post' ? unsharePost : unshareMemory)(arjun.call, id, circle))
      return []
    },
    'its thing is taken down there': async ({ id }) => {
      must(await takeDown(family.meera.call, family.circle, { kind, id }))
      return []
    },
    'somebody reported its thing': async ({ id }) => {
      must(await report(family.appa.call, { kind, id }, 'other'))
      return ['Arjun', 'Meera']
    },
    'somebody reported the reply': async ({ said }) => {
      must(await report(family.appa.call, { kind: 'post', id: said }, 'other'))
      return ['Arjun', 'Meera']
    },
    'the reply is taken down there': async ({ said }) => {
      must(await family.arjun.call('takeOutPost', { circleId: family.circle.id, postId: said }))
      return ['Meera']
    },
    'somebody blocked whoever wrote it': async () => {
      must(await block(family.appa.call, family.meera))
      return ['Arjun', 'Meera']
    },
    'somebody blocked whoever shared the thing': async () => {
      must(await block(family.appa.call, family.arjun))
      return ['Arjun', 'Meera']
    },
    'whoever wrote it left': async () => {
      must(await leaveCircle(family.meera.call, family.circle))
      return ['Arjun', 'Appa']
    },
    'whoever shared the thing left, and it stays': async () => {
      must(await leaveCircle(family.arjun.call, family.circle))
      return ['Meera', 'Appa']
    },
    'somebody was taken out of the circle': async () => {
      must(await removeMember(family.arjun.call, family.circle, family.appa.id))
      return ['Arjun', 'Meera']
    },
    'it is deleted': async ({ said }) => {
      must(await deletePost(family.meera.call, said))
      return []
    },
  }
  it.each(Object.keys(ENDS))('once %s', async (what) => {
    const its = await answered(kind)
    const screens = [
      { name: 'Arjun', hears: await watches(family.arjun.call) },
      { name: 'Appa', hears: await watches(family.appa.call) },
    ]
    const left = (await ENDS[what]?.(its)) ?? []
    await family.world.settle()
    expect(await its.seenBy()).toEqual(left)
    // Whoever doesn't see it any more loses it from an open screen, too.
    for (const { name, hears } of screens) {
      if (!left.includes(name)) expect([name, drops(await hears(), its.said)]).toEqual([name, true])
    }
  })
})

it('is news for the others on an open screen, and not for whoever wrote it', async () => {
  const { world, arjun, meera, suresh, circle } = family
  const { to } = await answered('post')
  const [others, own, elsewhere] = [
    await watches(arjun.call),
    await watches(meera.call),
    await watches(suresh.call),
  ] as const
  await replies(world, meera, circle, to, 'And so big')
  expect(await others()).toMatchObject({ hasNew: true })
  expect(await own()).toMatchObject({ gone: [], startAnew: false })
  expect(await elsewhere()).toMatchObject({ gone: [], startAnew: false, hasNew: false })
  await world.tick()
  await world.settle()
  expect([await others(), await own(), await elsewhere()].map(({ hasNew }) => hasNew)).toEqual([false, false, false])
})

it('stands last when its look took longer than that of another one, so nobody misses it', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { to } = await answered('post')
  world.safety.asked = []
  const letGo = holdBack({ world })
  must(await sendReply(meera.call, circle, to, { text: 'Said first' }))
  await vi.waitFor(() => {
    expect(world.safety.asked).toHaveLength(1)
  })
  world.safety.before = () => Promise.resolve()
  world.change({ safetyWaitMs: 60_000 })
  must(await sendReply(appa.call, circle, to, { text: 'Said second' }))
  letGo()
  await world.settle()
  expect(await readsUnder(arjun, circle, to)).toEqual([null, 'Said second', 'Said first'])
})

it('with a recording is out wherever that stands in the circle, and comes back one by one', async () => {
  const { world, arjun, meera, circle } = family
  const { said, to } = await answered('post')
  const [sea, school] = [
    await writes(arjun.call, 'The sea', [circle]),
    await writes(arjun.call, 'The school', [circle]),
  ]
  await world.settle()
  const says = async (id: string) =>
    sendReply(meera.call, circle, under('post', id), { text: 'Listen', recordingId: await speaks(world, meera) })
  must(await says(sea))
  await world.settle()
  const there = async () => [
    await readsUnder(arjun, circle, to),
    await readsUnder(arjun, circle, under('post', sea)),
    await readsUnder(arjun, circle, under('post', school)),
  ]
  expect(await there()).toEqual([[null], ['Listen'], []])
  must(await arjun.call('takeOutPost', { circleId: circle.id, postId: said }))
  expect(await there()).toEqual([[], [], []])
  // Sent at once, it is only recognised a moment later.
  must(await says(school))
  await world.settle()
  expect(await there()).toEqual([[], [], []])
  const own = must(await seeReplies(meera.call, circle, under('post', school))).items
  expect(own.map(({ takenDown }) => takenDown?.length)).toEqual([1])
  const list = async () => must(await seeTakenDown(arjun.call)).items
  expect(await list()).toMatchObject([{ kind: 'post', isReply: true }])
  for (const left of [2, 1, 0]) {
    must(await letItBack(arjun.call, (await list())[0]?.id ?? ''))
    const now = await there()
    expect([now[0], now.flat().filter((text) => text === 'Listen').length]).toEqual([[null], 2 - left])
    expect(await list()).toHaveLength(left)
  }
})

it('stays a reply in the list of whoever took it out, also once it is deleted', async () => {
  const { arjun, circle, appa, world } = family
  const post = await writes(arjun.call, 'The old photo', [circle])
  const id = await replies(world, appa, circle, under('post', post), 'Lovely')
  must(await arjun.call('takeOutPost', { circleId: circle.id, postId: id }))
  const before = must(await seeTakenDown(arjun.call)).items
  expect(before).toMatchObject([{ kind: 'post', isReply: true }])
  must(await deletePost(appa.call, id))
  expect(must(await seeTakenDown(arjun.call)).items).toEqual(before)
})

it('keeps its words and its circle, whatever another release tries', async () => {
  const { said } = await answered('post')
  const { db } = family.world
  await expect(db.query("update post set text = 'Other words' where id = $1", [said])).rejects.toThrow()
  await expect(
    db.query('insert into post_circle (post_id, circle_id) values ($1, $2)', [said, family.cousins.id]),
  ).rejects.toThrow()
  expect(await isKept(said)).toBe(true)
})

it('goes on waiting for its look, when the release before finds it in no circle', async () => {
  const { said, seenBy } = await answered('post')
  const { world } = family
  const now = async () => (await world.db.query('select status from safety_check where post_id = $1', [said])).rows
  await world.db.query("update safety_check set status = 'checking', next_try_at = now() where post_id = $1", [said])
  expect(await seenBy()).toEqual(['Meera'])
  await world.db.query("update safety_check set status = 'taken_back' where post_id = $1", [said])
  expect(await now()).toEqual([{ status: 'checking' }])
  await world.settle()
  await world.tick()
  await world.settle()
  expect(await now()).toEqual([{ status: 'fine' }])
  expect(await seenBy()).toEqual(['Arjun', 'Meera', 'Appa'])
})

describe('one that nobody could see yet', () => {
  /** Under something for a child, by Appa. */
  async function waits() {
    const { world, meera, appa, circle, child } = family
    const id = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
    await world.settle()
    world.change({ shareWaitMinutes: WAIT })
    const to = under('post', id)
    const recordingId = await speaks(world, appa)
    const { id: said } = must(await sendReply(appa.call, circle, to, { recordingId }))
    await world.settle()
    return { to, said, recordingId }
  }
  it.each(['leaves', 'is taken out'])('goes when whoever wrote it %s', async (how) => {
    const { world, arjun, appa, circle } = family
    const { to, said } = await waits()
    must(await (how === 'leaves' ? leaveCircle(appa.call, circle) : removeMember(arjun.call, circle, appa.id)))
    expect(await isKept(said)).toBe(false)
    await waitIsOver(world)
    expect(await readsUnder(arjun, circle, to)).toEqual([])
  })
  it('is news once it opens, once, for whoever can see it there', async () => {
    const { world, arjun, meera, appa, suresh } = family
    const { to } = await waits()
    // Suresh is only in the other circle. Meera has blocked Appa, so she doesn’t see what he says.
    must(await block(meera.call, appa))
    const screens: (() => Promise<{ hasNew: boolean }>)[] = []
    for (const { call } of [arjun, meera, appa, suresh]) screens.push(await watches(call))
    const news = async () => {
      const all = []
      for (const hears of screens) all.push((await hears()).hasNew)
      return all
    }
    await world.tick()
    expect(await news()).toEqual([false, false, false, false])
    await waitIsOver(world)
    expect(await news()).toEqual([true, false, false, false])
    await world.tick()
    expect(await news()).toEqual([false, false, false, false])
    expect(await readsUnder(meera, family.circle, to)).toEqual([])
  })
  it('goes when the circle is closed, and doesn’t come back with it', async () => {
    const { world, arjun, circle } = family
    const { said } = await waits()
    must(await closeCircle(arjun.call, circle, 'Raman family', { password: PASSWORD }))
    expect(await isKept(said)).toBe(false)
    must(await bringBack(arjun.call, circle))
    await waitIsOver(world)
    expect(await isKept(said)).toBe(false)
  })
  it('stays when somebody else leaves, and opens as it would have', async () => {
    const { world, arjun, meera, circle } = family
    const { to, said, recordingId } = await waits()
    expect(await seeMedia(arjun.call, recordingId)).toEqual(NOT_FOUND)
    must(await leaveCircle(arjun.call, circle))
    expect(await isKept(said)).toBe(true)
    await waitIsOver(world)
    expect(must(await seeReplies(meera.call, circle, to)).items.map(({ id }) => id)).toEqual([said])
  })
})
