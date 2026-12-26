import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { leaveCircle, relativeIn, removeMember, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { seeReadings } from '../support/readings'
import { asks, says, seeGathering } from '../support/gatherings'
import { atHome } from '../support/home'
import { seeEnvelopes, seeLetters, sendLetter } from '../support/letters'
import { removeChild } from '../support/children'
import {
  allowChild,
  askParent,
  becomeParent,
  childrenIn,
  circlesOf,
  keepChildOut,
  letNewcomerSee,
  parentRequests,
  seeNewcomers,
  stepBack,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import {
  changePost,
  seeCircleTimeline,
  seePost,
  seePostSharing,
  seeTimeline,
  sharePost,
  unsharePost,
  writes,
} from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

let on: TwoCircles
beforeEach(async () => {
  on = await twoCircles()
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
})
afterEach(() => {
  expect(on.world.problems).toEqual([])
})
const about = () => ({ forChildId: on.child.id })
const both = async () => {
  must(await askParent(on.meera.call, on.child.id, on.arjun))
  must(await becomeParent(on.arjun.call, on.child.id, [on.cousins]))
}
const newId = async (call = on.meera.call) => must(await seeNewcomers(call)).items[0]?.id ?? ''
const listed = async ({ call }: Someone) => must(await childrenIn(call, on.cousins)).items.length

describe('a parent who goes before answering', () => {
  it.each([
    ['leaves the circle', () => leaveCircle(on.arjun.call, on.cousins)],
    ['is taken out', () => removeMember(on.meera.call, on.cousins, on.arjun.id)],
  ])(
    '%s: the yes of the other, said before that, isn’t lost for good, or the child is there no longer',
    async (_how, goes) => {
      await both()
      const ravi = await relativeIn(on.world, on.cousins, 'Ravi')
      must(await letNewcomerSee(on.meera.call, on.child.id, await newId()))
      must(await goes())
      // Either it opens now, or somebody is still asked: `saidYes` with nobody to wait for asks nobody.
      const open = (await listed(ravi)) === 1
      const { items } = must(await seeNewcomers(on.meera.call))
      const isAsked = items.some(({ saidYes, waitsFor }) => !saidYes || waitsFor.length > 0)
      const [place] = must(await circlesOf(on.meera.call, on.child.id)).items
      if (place?.isAllowed) {
        expect({ open, isAsked }).not.toEqual({ open: false, isAsked: false })
        return
      }
      // The child is there no longer. A first yes of the one who went covers everybody there.
      must(await allowChild(on.arjun.call, on.child.id, on.cousins))
      must(await allowChild(on.meera.call, on.child.id, on.cousins))
      expect(await listed(ravi)).toBe(1)
    },
  )

  it('steps back: the yes of the other counts', async () => {
    await both()
    const ravi = await relativeIn(on.world, on.cousins, 'Ravi')
    must(await letNewcomerSee(on.meera.call, on.child.id, await newId()))
    must(await stepBack(on.arjun.call, on.child.id))
    expect(await listed(ravi)).toBe(1)
  })
})

describe('what was kept from somebody new', () => {
  it('reaches them once it is shared with the circle anew, after a new yes to everybody there', async () => {
    const { meera, cousins, child, world } = on
    const id = await writes(meera.call, 'Her first step', [cousins], about())
    const ravi = await relativeIn(world, cousins, 'Ravi')
    must(await keepChildOut(meera.call, child.id, cousins))
    must(await allowChild(meera.call, child.id, cousins))
    expect(await listed(ravi)).toBe(1)
    must(await sharePost(meera.call, id, cousins))
    await world.settle()
    // Every other post for the child opens for him now. If this one doesn't, the author has to be told.
    const told = must(await seePostSharing(meera.call, id, cousins)).people.map(({ personId }) => personId)
    expect({ sees: (await seePost(ravi.call, id)).ok, told: told.includes(ravi.id) }).toEqual({
      sees: true,
      told: true,
    })
  })

  it('reaches them when its author shares it anew, once it is for no child', async () => {
    const { meera, cousins, child, world } = on
    const id = await writes(meera.call, 'Her first step', [cousins], about())
    const ravi = await relativeIn(world, cousins, 'Ravi')
    must(await removeChild(meera.call, child.id))
    must(await unsharePost(meera.call, id, cousins))
    must(await sharePost(meera.call, id, cousins))
    await world.settle()
    expect((await seePost(ravi.call, id)).ok).toBe(true)
  })
})

it('no list, count, page or reading tells somebody new that there is anything for a child', async () => {
  const { world, meera, suresh, cousins } = on
  const post = await writes(meera.call, 'Her first step', [cousins], about())
  const { thread } = must(await asks(meera.call, cousins, suresh, 'Which swing?', about()))
  const story = await says(suresh.call, thread.id, 'The red one, dear Bujji.')
  must(await meera.call('confirmSpeaker', { turnId: story.id }))
  await world.settle()
  const ravi = await relativeIn(world, cousins, 'Ravi')
  must(await sendLetter(meera.call, cousins, { to: 'everyone', text: 'Dear all', ...about() }))
  await world.settle()
  await world.tick()
  const c = { circleId: cousins.id }
  const answers = {
    timeline: must(await seeCircleTimeline(ravi.call, cousins)).items,
    mine: must(await seeTimeline(ravi.call)).items,
    letters: must(await seeLetters(ravi.call)).items,
    envelopes: must(await seeEnvelopes(ravi.call)).items,
    readings: must(await seeReadings(ravi.call, cousins)).items,
    threads: must(await send<{ items: object[] }>(ravi.call, 'seeThreads', c)).items,
    news: must(await send<object>(ravi.call, 'seeNews', {})),
    home: must(await atHome(ravi.call)).circles.find(({ id }) => id === cousins.id),
  }
  for (const list of ['timeline', 'mine', 'letters', 'envelopes', 'readings', 'threads'] as const)
    expect([list, answers[list]]).toEqual([list, []])
  for (const id of [post, thread.id, story.id, 'Bujji']) expect(JSON.stringify(answers)).not.toContain(id)
  expect((await seeGathering(ravi.call, thread.id)).ok).toBe(false)
  for (const [name, input] of [
    ['reply', { threadId: thread.id, said: { kind: 'text', text: 'Me too' } }],
    ['leaveGathering', { threadId: thread.id }],
    ['seeShow', { turnId: story.id }],
  ] as const)
    expect(await send(ravi.call, name, input)).toEqual({ ok: false, error: 'not_found' })
})

it('a change to a hidden post, and its going, reach nobody new; one in two circles opens only through the other', async () => {
  const { world, meera, cousins, circle, child } = on
  must(await allowChild(meera.call, child.id, circle))
  const ravi = await relativeIn(world, cousins, 'Ravi')
  const id = await writes(meera.call, 'Her first step', [cousins, circle], about())
  await world.settle()
  expect((await seePost(ravi.call, id)).ok).toBe(false)
  expect((await seePost(on.appa.call, id)).ok).toBe(true)
  must(await changePost(meera.call, id, { text: 'Her second step' }))
  await world.settle()
  expect((await seePost(ravi.call, id)).ok).toBe(false)
})

it('somebody new who was asked to be a parent, and hasn’t answered, still sees nothing there', async () => {
  const { world, meera, cousins, child } = on
  const post = await writes(meera.call, 'Her first step', [cousins], about())
  const ravi = await relativeIn(world, cousins, 'Ravi')
  must(await askParent(meera.call, child.id, ravi))
  expect(must(await parentRequests(ravi.call)).items).toHaveLength(1)
  expect((await seePost(ravi.call, post)).ok).toBe(false)
  must(await becomeParent(ravi.call, child.id, [cousins]))
  expect((await seePost(ravi.call, post)).ok).toBe(true)
  // Once they step back they were never shown it, and the other is asked.
  must(await stepBack(ravi.call, child.id))
  expect((await seePost(ravi.call, post)).ok).toBe(false)
  expect(must(await seeNewcomers(meera.call)).items).toMatchObject([{ person: { personId: ravi.id } }])
})
