import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Circle, Entry as TimelineEntry } from '@anvaya/shared'
import { sharedIn } from '../../web/src/flows/whats-new'
import { wordsFrom } from '../../web/src/flows/words'
import { en } from '../../web-grey/src/copy/en'
import { newLine } from '../../web-grey/src/whats-new'
import { WAIT, waitIsOver } from '../support/calm'
import { leaveCircle, newPerson, relativeIn, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { circlesOf } from '../support/circles-at-home'
import { changeMemory, createMemory } from '../support/memories'
import { must } from '../support/people'
import { replies, sendReply, under } from '../support/replies'
import { block, unblock } from '../support/safety'
import { hasNew, isNew, markSeen } from '../support/seen'
import { childAtHome } from '../support/taken-down'
import { addToJustMe } from '../support/just-me'
import { deletePost, everyPage, joins, seeCircleTimeline, seesIn, seeTimeline, writes } from '../support/timelines'
import type { Entry, Page, Paging } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

const { words } = wordsFrom(en, null)
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

let world: World
let arjun: Someone
let meera: Someone
let suresh: Someone
let family: Circle
let cousins: Circle
beforeEach(async () => {
  world = await createWorld()
  arjun = await newPerson(world, 'Arjun')
  family = must(await startAlone(arjun.call, 'Raman family'))
  cousins = must(await startAlone(arjun.call, 'Cousins'))
  meera = await relativeIn(world, family, 'Meera')
  suresh = await relativeIn(world, cousins, 'Suresh')
})
afterEach(() => {
  expect(world.problems).toEqual([])
})

const allOf = (pages: Page[]) => pages.flatMap(({ items }) => items)
/** What the card of a thing says in that circle, or among everything when none is given. */
async function card({ call }: Someone, circle: Circle | null, id: string, paging: Paging = {}): Promise<Entry> {
  const seen = circle ? await seeCircleTimeline(call, circle, paging) : await seeTimeline(call, paging)
  const found = must(seen).items.find((one) => one.id === id)
  if (!found) throw new Error('It is not there')
  return found
}
const nobodyReplied = async (who: Someone, circle: Circle, id: string) => {
  const says = await card(who, circle, id)
  expect(says.lastReply).toBeUndefined()
  return says
}
const opens = async ({ call }: Someone, id: string, kind = 'post') => must(await markSeen(call, kind, id))
const lastArrived = async ({ call }: Someone, { id }: Circle) =>
  (await circlesOf(call)).find((one) => one.id === id)?.lastArrivedAt

describe('31 somebody replied, on the timeline', () => {
  it('31.18 a post comes up when somebody replies, says who did, and is new again until it is opened', async () => {
    const tree = await writes(arjun.call, 'The mango tree', [family])
    const gate = await writes(arjun.call, 'The gate', [family])
    await opens(meera, tree)
    const papa = await relativeIn(world, family, 'Raman')
    expect(await seesIn(meera.call, family)).toEqual(['The gate', 'The mango tree'])
    expect(await isNew(meera.call, tree)).toBe(false)

    await replies(world, papa, family, under('post', tree), 'I climbed it')
    expect(await seesIn(meera.call, family)).toEqual(['The mango tree', 'The gate'])
    expect(await card(meera, family, tree)).toMatchObject({ isNew: true, lastReply: { from: { name: 'Raman' } } })
    expect(await card(meera, null, tree)).toMatchObject({ isNew: true, lastReply: { from: { name: 'Raman' } } })
    const unopened = must(await seeTimeline(meera.call, { unopened: true })).items
    expect(unopened.map(({ post }) => post?.text)).toEqual(['The mango tree', 'The gate'])
    // The circle says the same as its timeline.
    expect(await lastArrived(meera, family)).toBe((await card(meera, family, tree)).arrivedAt)

    await opens(meera, tree)
    expect(await card(meera, family, tree)).toMatchObject({ isNew: false, lastReply: { from: { name: 'Raman' } } })
    await replies(world, papa, family, under('post', tree), 'And fell')
    expect(await isNew(meera.call, tree)).toBe(true)
    // What she hasn't opened yet at all is new by itself.
    await replies(world, papa, family, under('post', gate), 'It creaks')
    expect(await card(meera, family, tree)).toMatchObject({ lastReply: { circleId: family.id, isThingNew: false } })
    expect(await card(meera, family, gate)).toMatchObject({ lastReply: { circleId: family.id, isThingNew: true } })
  })

  it('31.19 one’s own post is new to them too when somebody replies, and one’s own reply never is', async () => {
    const tree = await writes(arjun.call, 'The mango tree', [family])
    await replies(world, arjun, family, under('post', tree), 'It is still there')
    expect(await card(arjun, family, tree)).toMatchObject({ isNew: false, lastReply: { from: { name: 'Arjun' } } })
    expect(await hasNew(arjun.call, family)).toBe(false)
    await replies(world, meera, family, under('post', tree), 'I climbed it')
    expect(await card(arjun, family, tree)).toMatchObject({ isNew: true, lastReply: { from: { name: 'Meera' } } })
    expect(await hasNew(arjun.call, family)).toBe(true)
    await opens(arjun, tree)
    expect(await hasNew(arjun.call, family)).toBe(false)
    expect(await isNew(arjun.call, tree)).toBe(false)
  })

  it('31.18 it says who said what is new, also when somebody else’s came after that', async () => {
    const papa = await relativeIn(world, family, 'Raman')
    const tree = await writes(arjun.call, 'The mango tree', [family])
    const to = under('post', tree)
    await replies(world, meera, family, to, 'I climbed it')
    await replies(world, arjun, family, to, 'It is still there')
    const saysOf = async (who: Someone) => {
      const entry = (await card(who, family, tree)) as unknown as TimelineEntry
      const [one] = sharedIn([entry])
      return one && newLine(one, { me: who.id, members: family.members }, words)
    }
    expect(await saysOf(arjun)).toMatchObject({
      title: 'Meera replied',
      to: `/posts/${tree}?replied=${family.id}`,
      where: 'Raman family',
    })
    await opens(arjun, tree)
    expect(await saysOf(arjun)).toBeUndefined()
    // All is opened, so it is the last one.
    expect(await card(arjun, family, tree)).toMatchObject({ lastReply: { from: { name: 'Arjun' } } })

    must(await block(arjun.call, meera))
    await replies(world, meera, family, to, 'And fell')
    await replies(world, papa, family, to, 'I saw it')
    await opens(arjun, tree)
    must(await unblock(arjun.call, meera))
    expect(await saysOf(arjun)).toMatchObject({ title: 'Meera replied' })
  })

  it('31.20 a reply says nothing in another circle, not even to somebody who is in both', async () => {
    const tree = await writes(arjun.call, 'The mango tree', [family, cousins])
    const gate = await writes(arjun.call, 'The gate', [family, cousins])
    await opens(suresh, tree)
    await opens(suresh, gate)
    const before = [await card(suresh, cousins, tree), await lastArrived(suresh, cousins)]
    await replies(world, meera, family, under('post', tree), 'I climbed it')

    expect([await card(suresh, cousins, tree), await lastArrived(suresh, cousins)]).toEqual(before)
    expect(await hasNew(suresh.call, cousins)).toBe(false)
    expect(await seesIn(suresh.call, cousins)).toEqual(['The gate', 'The mango tree'])
    // Arjun is in both.
    expect((await nobodyReplied(arjun, cousins, tree)).isNew).toBe(false)
    expect(await hasNew(arjun.call, cousins)).toBe(false)
    expect(await hasNew(arjun.call, family)).toBe(true)
    expect(await seesIn(arjun.call, cousins)).toEqual(['The gate', 'The mango tree'])
    expect(await seesIn(arjun.call, family)).toEqual(['The mango tree', 'The gate'])
  })

  it('31.21 it stands where it stood by the day it happened, in Just me, and among one’s own posts', async () => {
    const day = { year: 1974, month: 6, day: 2 }
    const tree = await writes(arjun.call, 'The mango tree', [family], { happened: day })
    await writes(arjun.call, 'The gate', [family], { happened: day })
    must(await addToJustMe(meera.call, { kind: 'post', id: tree }))
    const before = async () => [
      await seesIn(meera.call, family, { order: 'happened' }),
      must(await seeTimeline(meera.call, { justMe: true })).items.map(({ arrivedAt }) => arrivedAt),
      must(await arjun.call('seePosts', {})).items.map(({ text }) => text),
    ]
    const stood = await before()
    await replies(world, meera, family, under('post', tree), 'I climbed it')
    expect(await before()).toEqual(stood)
    expect(must(await seeTimeline(meera.call, { justMe: true })).items[0]).not.toHaveProperty('lastReply')
  })

  it('31.22 while somebody turns the pages, what comes up is neither missed nor there twice', async () => {
    const ids: string[] = []
    for (let day = 0; day < 6; day += 1) ids.push(await writes(arjun.call, `Day ${String(day)}`, [family]))
    let left = ids.length
    const pages = await everyPage(
      (paging) => seeCircleTimeline(meera.call, family, paging),
      { limit: 2 },
      async () => {
        left -= 3
        const next = ids[Math.max(left, 0)] ?? ''
        await replies(world, arjun, family, under('post', next), 'And then')
      },
    )
    expect(allOf(pages).map(({ id }) => id)).toEqual(ids.toReversed())
  })

  it('31.23 it goes back to its place when the reply goes, and for whoever doesn’t see it, it never came up', async () => {
    const papa = await relativeIn(world, family, 'Raman')
    const tree = await writes(arjun.call, 'The mango tree', [family])
    const there = await card(meera, family, tree)
    await opens(papa, tree)
    await opens(meera, tree)
    must(await block(meera.call, papa))
    const said = await replies(world, papa, family, under('post', tree), 'I climbed it')
    expect(await nobodyReplied(meera, family, tree)).toMatchObject({ isNew: false, arrivedAt: there.arrivedAt })
    must(await unblock(meera.call, papa))
    expect(await card(meera, family, tree)).toMatchObject({ isNew: true, lastReply: { from: { name: 'Raman' } } })

    must(await arjun.call('takeOutPost', { circleId: family.id, postId: said }))
    expect(await nobodyReplied(meera, family, tree)).toMatchObject({ isNew: false, arrivedAt: there.arrivedAt })
    // Nor for whoever wrote it, although they still find it there.
    expect(await nobodyReplied(papa, family, tree)).toMatchObject({ arrivedAt: there.arrivedAt })
    must(await deletePost(papa.call, said))
    expect(await nobodyReplied(meera, family, tree)).toMatchObject({ isNew: false, arrivedAt: there.arrivedAt })
  })

  it('31.24 what was opened in one circle isn’t new again when somebody leaves another, and nothing from before they came is', async () => {
    await joins(world, cousins, meera)
    const tree = await writes(arjun.call, 'The mango tree', [family, cousins])
    await replies(world, suresh, cousins, under('post', tree), 'I climbed it')
    await replies(world, arjun, family, under('post', tree), 'So did I')
    await opens(meera, tree)
    expect(await isNew(meera.call, tree)).toBe(false)
    must(await leaveCircle(meera.call, family))
    expect(await isNew(meera.call, tree)).toBe(false)
    const kavya = await relativeIn(world, cousins, 'Kavya')
    expect(await card(kavya, cousins, tree)).toMatchObject({ isNew: false, lastReply: { from: { name: 'Suresh' } } })
  })
})

describe('31 somebody replied, where something is for a child', () => {
  it('31.25 the memory comes up only for those who find that reply, and only once it has opened', async () => {
    const {
      world: theirs,
      arjun: papa,
      meera: mama,
      suresh: uncle,
      circle,
      cousins: others,
      child,
    } = await childAtHome()
    const steps = await writes(mama.call, 'Her first steps', [circle], { forChildId: child.id })
    await theirs.settle()
    const things = [{ kind: 'post', id: steps }]
    const spring = must(await createMemory(mama.call, { title: 'Spring', circleIds: [others.id], things })).id
    await theirs.settle()
    for (const who of [papa, uncle]) await opens(who, spring, 'memory')
    const seenBy = async (who: Someone) => [
      await card(who, others, spring),
      await hasNew(who.call, others),
      await lastArrived(who, others),
    ]
    const before = [await seenBy(uncle), await seenBy(papa), await seenBy(mama)]
    theirs.change({ shareWaitMinutes: WAIT })
    must(await sendReply(papa.call, others, under('memory', spring), { text: 'How she walks' }))
    await theirs.settle()
    expect([await seenBy(uncle), await seenBy(papa), await seenBy(mama)]).toEqual(before)
    await waitIsOver(theirs)
    // Everything is eleven minutes older now, also this.
    const there = await nobodyReplied(uncle, others, spring)
    expect(there.isNew).toBe(false)
    expect([await hasNew(uncle.call, others), await lastArrived(uncle, others)]).toEqual([false, there.arrivedAt])
    expect(await card(mama, others, spring)).toMatchObject({ isNew: true, lastReply: { from: { name: 'Arjun' } } })
    expect(await hasNew(mama.call, others)).toBe(true)
    expect(await card(papa, others, spring)).toMatchObject({ isNew: false, lastReply: { from: { name: 'Arjun' } } })

    await replies(theirs, uncle, others, under('memory', spring), 'Nice garden')
    must(await changeMemory(mama.call, spring, { title: 'Spring', things }))
    expect(await card(uncle, others, spring)).toMatchObject({ isNew: false, lastReply: { from: { name: 'Suresh' } } })
    expect(theirs.problems).toEqual([])
  })
})
