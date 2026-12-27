import { beforeEach, expect, it } from 'vitest'
import { invitationFor, invite, newPerson, PASSWORD, relativeIn, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { closeAccount } from '../support/closing'
import { asks, tells } from '../support/conversations'
import { accepts } from '../support/invitations'
import { addToJustMe, entriesOf, inJustMe, isMarked, mine, seeJustMe, takeOutOfJustMe } from '../support/just-me'
import { takeBack, writeTo, writeToAll } from '../support/letters'
import { createMemory, shareMemory, unshareMemory } from '../support/memories'
import { must } from '../support/people'
import { everyPage, seeTimeline, sharePost, unsharePost, writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

type Circle = Awaited<ReturnType<typeof home>>
const home = async (name: string) => must(await startAlone(arjun.call, name))
const HIDDEN = { ok: false, error: 'not_found' }

let world: World
let arjun: Someone
let meera: Someone
let family: Circle
let cousins: Circle
/** Meera is in both of Arjun's circles. */
beforeEach(async () => {
  world = await createWorld()
  arjun = await newPerson(world, 'Arjun')
  family = await home('Raman family')
  cousins = await home('Cousins')
  meera = await relativeIn(world, family, 'Meera')
  await comes(cousins)
})
async function comes(circle: Circle) {
  must(await invite(arjun.call, circle, 'Meera'))
  must(await accepts(meera.call, await invitationFor(world, 'Meera')))
}
const rows = async () => (await world.db.query('select * from just_me')).rows.length
const remember = async (by: Someone, title: string, circles: Circle[] = []) =>
  must(await createMemory(by.call, { title, circleIds: circles.map(({ id }) => id) })).id

/** One of each that Arjun shared with the family. */
async function oneOfEach() {
  const thread = await asks(meera, family, arjun)
  const turn = await tells(arjun, meera, thread)
  return {
    threadId: thread.id,
    things: [
      mine('post', await writes(arjun.call, 'The beach', [family])),
      mine('turn', turn),
      mine('letter', must(await writeToAll(arjun.call, family, 'For all')).id),
      mine('memory', await remember(arjun, 'Summer', [family])),
    ],
  }
}

it('nothing comes in by itself, whoever made it', async () => {
  await oneOfEach()
  must(await writeTo(arjun.call, family, meera, 'Only for you'))
  for (const { call } of [arjun, meera]) expect(await inJustMe(call)).toEqual([])
  expect(await rows()).toBe(0)
})

it('what is theirs and in no circle stands there, and nobody else’s', async () => {
  const [post, memory] = [await writes(arjun.call, 'A quiet day'), await remember(arjun, 'Notes')]
  expect(await inJustMe(arjun.call)).toEqual([memory, post])
  expect(await inJustMe(meera.call)).toEqual([])
})

it('each thing comes in once they add it, once, and goes when they take it out', async () => {
  const { things, threadId } = await oneOfEach()
  for (const what of things) {
    expect(await isMarked(meera.call, what, threadId), what.kind).toBe(false)
    for (let n = 0; n < 2; n += 1) must(await addToJustMe(meera.call, what))
    expect(await isMarked(meera.call, what, threadId), what.kind).toBe(true)
  }
  expect(await rows()).toBe(4)
  const found = await inJustMe(meera.call)
  expect(found.toSorted()).toEqual(things.map(({ kind, id }) => (kind === 'turn' ? threadId : id)).toSorted())
  for (const entry of await entriesOf(meera.call)) expect(entry.circles).toEqual([{ id: family.id, name: family.name }])

  for (const what of things) for (let n = 0; n < 2; n += 1) must(await takeOutOfJustMe(meera.call, what))
  expect([await inJustMe(meera.call), await rows()]).toEqual([[], 0])
  // It never left the circle.
  const everything = (await everyPage((paging) => seeTimeline(meera.call, paging), {})).flatMap(({ items }) => items)
  expect(everything).toHaveLength(4)
})

it('nobody learns that it was added, not even who made it', async () => {
  const { things, threadId } = await oneOfEach()
  const looks = async () => {
    const timeline = must(await seeTimeline(arjun.call))
    const marks = await Promise.all(things.map((what) => isMarked(arjun.call, what, threadId)))
    return JSON.stringify([timeline, marks, await inJustMe(arjun.call)])
  }
  const [before, changes] = [await looks(), must(await arjun.call('seeChanges', {})).next]
  for (const what of things) must(await addToJustMe(meera.call, what))
  expect(await looks()).toBe(before)
  expect(must(await arjun.call('seeChanges', { since: changes }))).toMatchObject({ gone: [], hasNew: false })
})

it('what they can’t see can’t be added, and says the same as what isn’t there', async () => {
  const kavya = await relativeIn(world, family, 'Kavya')
  const later = new Date(Date.now() + 9e7).toISOString()
  const thread = await asks(arjun, family, meera)
  const unheard = must(await meera.call('reply', { threadId: thread.id, said: { kind: 'text', text: 'The sea' } })).id
  const things = [
    mine('post', await writes(arjun.call, 'Only mine')),
    mine('post', await writes(arjun.call, 'Elsewhere', [cousins])),
    mine('memory', await remember(arjun, 'Elsewhere', [cousins])),
    mine('letter', must(await writeTo(arjun.call, family, meera, 'Only for you')).id),
    mine('letter', must(await writeTo(arjun.call, family, kavya, 'Slowly', { at: later })).id),
    mine('turn', unheard),
    ...(['post', 'turn', 'letter', 'memory'] as const).map((kind) => mine(kind, crypto.randomUUID())),
  ]
  for (const what of [...things, mine('memory', things[0]?.id ?? '')]) {
    expect(await addToJustMe(kavya.call, what), what.kind).toEqual(HIDDEN)
  }
  expect(await addToJustMe(world.browser(), mine('post', things[0]?.id ?? ''))).toMatchObject({ ok: false })
  expect([await rows(), await inJustMe(kavya.call)]).toEqual([0, []])
})

it('nobody takes out what somebody else added', async () => {
  const { things } = await oneOfEach()
  for (const what of things) must(await addToJustMe(meera.call, what))
  for (const what of things) must(await takeOutOfJustMe(arjun.call, what))
  expect(await rows()).toBe(4)
})

it('a page of the journal that they share stays, until they take it out', async () => {
  const [post, memory] = [await writes(arjun.call, 'My journal'), await remember(arjun, 'My notes')]
  must(await sharePost(arjun.call, post, family))
  must(await shareMemory(arjun.call, memory, family))
  expect(await inJustMe(arjun.call)).toEqual([memory, post])
  expect(await isMarked(arjun.call, mine('post', post))).toBe(true)
  for (const what of [mine('post', post), mine('memory', memory)]) must(await takeOutOfJustMe(arjun.call, what))
  expect(await inJustMe(arjun.call)).toEqual([])
  // Shared once more, it came from a circle and not from the journal.
  must(await sharePost(arjun.call, post, cousins))
  expect(await inJustMe(arjun.call)).toEqual([])
  for (const circle of [family, cousins]) must(await unsharePost(arjun.call, post, circle))
  must(await unshareMemory(arjun.call, memory, family))
  expect(await inJustMe(arjun.call)).toEqual([memory, post])
})

it('one’s own keeps its day, and what others made stands where it was added', async () => {
  const theirs = await writes(arjun.call, 'An old day', [family])
  const journal = await writes(meera.call, 'My journal')
  must(await addToJustMe(meera.call, mine('post', theirs)))
  const last = await writes(meera.call, 'My evening')
  must(await sharePost(meera.call, journal, family))
  expect(await inJustMe(meera.call)).toEqual([last, theirs, journal])
})

it('two stories of one conversation stand there once', async () => {
  const thread = await asks(meera, family, arjun)
  const first = await tells(arjun, meera, thread)
  const second = must(
    await arjun.call('reply', { threadId: thread.id, said: { kind: 'text', text: 'And the boats' } }),
  ).id
  for (const id of [first, second]) must(await addToJustMe(meera.call, mine('turn', id)))
  expect(await inJustMe(meera.call)).toEqual([thread.id])
  // What somebody says later is its latest here too, though nothing was added since.
  const third = must(
    await meera.call('reply', { threadId: thread.id, said: { kind: 'text', text: 'And the gulls' } }),
  ).id
  await world.settle()
  expect((await entriesOf(meera.call)).map(({ gathering }) => gathering?.latest.turnId)).toEqual([third])
  must(await takeOutOfJustMe(meera.call, mine('turn', first)))
  expect(await inJustMe(meera.call)).toEqual([thread.id])
})

it('a letter can be added once it is there, and not while it can still be taken back', async () => {
  const later = new Date(Date.now() + 9e7).toISOString()
  const coming = must(await writeTo(arjun.call, family, meera, 'Slowly', { at: later })).id
  for (const { call } of [arjun, meera]) expect(await addToJustMe(call, mine('letter', coming))).toEqual(HIDDEN)
  must(await takeBack(arjun.call, coming))
  const { id } = must(await writeTo(arjun.call, family, meera, 'Now'))
  for (const { call } of [arjun, meera]) must(await addToJustMe(call, mine('letter', id)))
  for (const { call } of [arjun, meera]) expect(await inJustMe(call)).toEqual([id])
})

it('it has pages and days of its own, and a place in another timeline is none here', async () => {
  const posts: string[] = []
  for (let n = 0; n < 5; n += 1) posts.unshift(await writes(arjun.call, `Day ${String(n)}`))
  const first = must(await seeJustMe(arjun.call, { limit: 2 }))
  const pages = await everyPage((paging) => seeJustMe(arjun.call, paging), { limit: 2 })
  expect(pages.map(({ items }) => items.length)).toEqual([2, 2, 1])
  expect(pages.flatMap(({ items }) => items.map(({ id }) => id))).toEqual(posts)
  expect(await seeTimeline(arjun.call, { before: first.next ?? '' })).toEqual({ ok: false, error: 'invalid_request' })
  expect(must(await seeJustMe(arjun.call, { to: '2001-01-01' })).items).toEqual([])
  expect(await seeTimeline(arjun.call, { justMe: true, unopened: true })).toEqual({
    ok: false,
    error: 'invalid_request',
  })
})

it('what they added goes with their account', async () => {
  const { things } = await oneOfEach()
  for (const what of things) for (const { call } of [arjun, meera]) must(await addToJustMe(call, what))
  must(await closeAccount(meera.call, { password: PASSWORD }))
  expect(await rows()).toBe(4)
})
