import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { drops, watches } from '../support/calm'
import { createMemory, changeMemory, put, seeCircleMemories, seeMemory, shareMemory, titles } from '../support/memories'
import { sends } from '../support/media'
import { allowChild, bothParents } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import {
  BAD,
  badPicture,
  casesOf,
  decide,
  lookAt,
  NOT_FOUND,
  onlyCase,
  postOf,
  report,
  seeRecords,
  startAdmin,
  takeOrder,
  twoAdmins,
} from '../support/safety'
import {
  askAdmins,
  askForItBack,
  childAtHome,
  downOf,
  herPicture,
  letItBack,
  onlyDown,
  seeTakenDown,
  takeDown,
} from '../support/taken-down'
import { changePost, seePost, seesIn, sharePost, writes } from '../support/timelines'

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

it('30.14 A parent whose child is allowed in a circle can take somebody else’s post or memory down there. It goes for everybody there at once, also from open screens, and other circles keep theirs.', async () => {
  const { world, arjun, meera, appa, suresh, circle, cousins } = family
  const post = await herPicture(family)
  must(await sharePost(arjun.call, post.id, cousins))
  const { id } = must(
    await createMemory(arjun.call, {
      title: 'The well',
      things: [put('media', await picture('the well')), put('post', post.id)],
      circleIds: [circle.id],
    }),
  )
  await world.settle()
  const hears = await watches(appa.call)
  must(await takeDown(meera.call, circle, post))
  expect(drops(await hears(), post.id)).toBe(true)
  for (const { call } of [appa, meera]) {
    expect(await seesIn(call, circle)).toEqual(['memory'])
  }
  expect(await seePost(appa.call, post.id)).toEqual(NOT_FOUND)
  expect(must(await seeMemory(appa.call, id)).things).toHaveLength(1)
  expect(await seesIn(suresh.call, cousins)).toEqual(['Look at this'])

  must(await takeDown(meera.call, circle, { kind: 'memory', id }))
  expect(drops(await hears(), id)).toBe(true)
  expect(titles(must(await seeCircleMemories(appa.call, circle)))).toEqual([])
  // Again, as when the answer got lost.
  must(await takeDown(meera.call, circle, post))
  expect(must(await seeTakenDown(meera.call)).items).toMatchObject([
    {
      kind: 'memory',
      isReply: false,
      circleId: circle.id,
      author: { personId: arjun.id },
      isAskedFor: false,
      adminsLetItBack: false,
    },
    { kind: 'post', isReply: false, circleId: circle.id },
  ])
})

it('30.15 Its author keeps it, and reads only that somebody would rather not have it there. It is no report: no admin hears of it, and nothing is kept for the police.', async () => {
  const { world, arjun, meera, circle } = family
  const { first } = await twoAdmins(world)
  const post = await herPicture(family)
  const hears = await watches(arjun.call)
  must(await takeDown(meera.call, circle, post))
  expect((await hears()).hasNew).toBe(true)
  const his = must(await seePost(arjun.call, post.id))
  expect(his).toMatchObject({ circles: [], media: [expect.anything()], takenDown: [expect.anything()] })
  expect(await onlyDown(arjun.call, post)).toEqual({
    id: expect.any(String) as string,
    ...{ circleId: circle.id, mayReturn: false, hasAsked: false, admins: 'not_asked' },
  })
  expect(his).not.toHaveProperty('check')
  for (const said of [meera.id, 'Meera', 'Bujji', family.child.id]) expect(JSON.stringify(his)).not.toContain(said)
  await world.settle()
  expect(await casesOf(first.call)).toEqual([])
  for (const table of ['admin_case', 'child_case', 'report', 'closed_file']) {
    expect((await world.db.query(`select 1 from ${table}`)).rows, table).toEqual([])
  }
})

it('30.16 It can be shared there again only without its pictures, or after a yes from whoever took it down. The same picture sent anew stays down too. A yes shares nothing by itself.', async () => {
  const { world, arjun, meera, appa, circle, cousins } = family
  const post = await herPicture(family)
  must(await takeDown(meera.call, circle, post))
  expect(await sharePost(arjun.call, post.id, circle)).toEqual(DOWN)
  must(await sharePost(arjun.call, post.id, cousins))

  const again = await writes(arjun.call, 'Once more', [circle], { mediaIds: [await picture()] })
  await world.settle()
  expect(await seesIn(appa.call, circle)).toEqual([])
  expect(await seePost(appa.call, again)).toEqual(NOT_FOUND)
  expect(must(await seePost(arjun.call, again)).circles).toEqual([])
  expect(await onlyDown(arjun.call, { kind: 'post', id: again })).toMatchObject({ mayReturn: false })
  await writes(arjun.call, 'Another one', [circle], { mediaIds: [await picture('the rain')] })
  await world.settle()
  expect(await seesIn(appa.call, circle)).toEqual(['Another one'])

  const [{ id: takenDownId } = { id: '' }] = must(await seeTakenDown(meera.call)).items
  must(await letItBack(meera.call, takenDownId))
  expect(must(await seeTakenDown(meera.call)).items).toEqual([])
  expect(await seesIn(appa.call, circle)).toEqual(['Another one'])
  expect(await onlyDown(arjun.call, post)).toMatchObject({ circleId: circle.id, mayReturn: true })
  must(await sharePost(arjun.call, post.id, circle))
  expect(await seesIn(appa.call, circle)).toEqual(['Look at this', 'Another one'])
  expect(await downOf(arjun.call, post)).toEqual([])
})

it('a memory can come back once its pictures are out of it, and words that were taken down can’t be written again', async () => {
  const { world, arjun, meera, appa, circle } = family
  const bad = put('media', await picture())
  const good = put('media', await picture('the rain'))
  const about = { title: 'Our summer', text: null, happened: null }
  const { id } = must(await createMemory(arjun.call, { ...about, things: [bad, good], circleIds: [circle.id] }))
  await world.settle()
  must(await takeDown(meera.call, circle, { kind: 'memory', id }))
  expect(await shareMemory(arjun.call, id, circle)).toEqual(DOWN)
  must(await changeMemory(arjun.call, id, { ...about, things: [good] }))
  await world.settle()
  // Nobody says which of the two it was.
  expect(await onlyDown(arjun.call, { kind: 'memory', id })).toMatchObject({ mayReturn: false })
  const other = put('media', await picture('the sea'))
  must(await changeMemory(arjun.call, id, { ...about, things: [other] }))
  await world.settle()
  expect(await onlyDown(arjun.call, { kind: 'memory', id })).toMatchObject({ mayReturn: true })
  must(await shareMemory(arjun.call, id, circle))
  expect(titles(must(await seeCircleMemories(appa.call, circle)))).toEqual(['Our summer'])

  const words = await writes(arjun.call, 'Where she goes to school', [circle])
  await world.settle()
  must(await takeDown(meera.call, circle, { kind: 'post', id: words }))
  must(await changePost(arjun.call, words, { text: 'Other words' }))
  expect(await sharePost(arjun.call, words, circle)).toEqual(DOWN)
  await writes(arjun.call, 'Where she goes to school', [circle])
  await world.settle()
  expect(await seesIn(appa.call, circle)).toEqual(['memory'])
})

it('30.17 Whatever is in the way, the answer is the same as for something that isn’t there, so nobody learns whether there is a child or a parent. At most five a day.', async () => {
  const { world, arjun, meera, appa, suresh, circle, cousins, child } = family
  const post = await herPicture(family)
  must(await sharePost(arjun.call, post.id, cousins))
  const hers = await writes(meera.call, 'My own', [circle])
  const waits = await writes(arjun.call, BAD, [circle])
  await world.settle()
  const nothing = { kind: 'post', id: crypto.randomUUID() } as const
  for (const [who, where, what] of [
    [appa, circle, post],
    [arjun, circle, { kind: 'post', id: hers }],
    [suresh, circle, post],
    [suresh, cousins, post],
    // Her child isn't allowed there.
    [meera, cousins, post],
    [meera, circle, { kind: 'post', id: hers }],
    [meera, circle, { kind: 'post', id: waits }],
    [meera, circle, { kind: 'memory', id: post.id }],
    [meera, circle, nothing],
  ] as const) {
    expect(await takeDown(who.call, where, what)).toEqual(NOT_FOUND)
  }
  must(await allowChild(meera.call, child.id, cousins))
  must(await takeDown(meera.call, cousins, post))
  const [{ id } = { id: '' }] = must(await seeTakenDown(meera.call)).items
  expect(must(await seeTakenDown(appa.call)).items).toEqual([])
  for (const { call } of [arjun, appa]) expect(await letItBack(call, id)).toEqual(NOT_FOUND)
  for (const { call } of [meera, appa]) {
    expect(await askForItBack(call, id)).toEqual(NOT_FOUND)
    expect(await askAdmins(call, id)).toEqual(NOT_FOUND)
  }

  const more = []
  for (let nth = 1; nth <= 5; nth += 1) more.push(await writes(arjun.call, `Nr. ${String(nth)}`, [circle]))
  await world.settle()
  const said = []
  for (const one of more) said.push(await takeDown(meera.call, circle, { kind: 'post', id: one }))
  expect(said.map(({ ok }) => ok)).toEqual([true, true, true, true, false])
  expect(said[4]).toEqual(refused('too_many_tries'))
})

it('30.18 Its author can ask whoever took it down, and the two admins once. No admin decides who took it down, or looks after a child it is about.', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { first } = await twoAdmins(world)
  const post = await herPicture(family)
  must(await takeDown(meera.call, circle, post))
  const { id } = await onlyDown(arjun.call, post)
  const hears = await watches(meera.call)
  must(await askForItBack(arjun.call, id))
  must(await askForItBack(arjun.call, id))
  expect((await hears()).hasNew).toBe(true)
  expect(must(await seeTakenDown(meera.call)).items).toMatchObject([{ id, isAskedFor: true }])
  expect(await casesOf(first.call)).toEqual([])

  must(await askAdmins(arjun.call, id))
  const one = await onlyCase(first.call)
  expect(one).toMatchObject({ kind: 'post', why: 'taken_down', about: null, reasons: [], decision: 'waiting' })
  expect(one.othersCanSee).toBe(false)
  expect(one).toMatchObject({ mayDecide: true, inYourCircle: false, closures: [], heldBefore: 0 })
  expect(must(await lookAt(first.call, one.id))).toMatchObject({ words: 'Look at this', files: [expect.anything()] })
  must(await decide(first.call, one.id, 'closed'))
  expect(await onlyDown(arjun.call, post)).toMatchObject({ mayReturn: false, admins: 'closed', hasAsked: true })
  must(await askAdmins(arjun.call, id))
  expect(await casesOf(first.call)).toEqual([])
  must(await decide(first.call, one.id, 'open'))
  expect(await onlyDown(arjun.call, post)).toMatchObject({ mayReturn: true })
  expect(must(await seeTakenDown(meera.call)).items).toMatchObject([{ id, adminsLetItBack: true }])
  must(await sharePost(arjun.call, post.id, circle))
  expect(await seesIn(appa.call, circle)).toEqual(['Look at this'])
  expect(await takeDown(meera.call, circle, post)).toEqual(NOT_FOUND)
  const did = must(await seeRecords(first.call)).items.map((line) => line.did)
  expect(did.slice(0, 3)).toEqual(['let_through', 'kept_closed', 'looked'])
})

it('for its author as an admin there is no such case, and a parent of the child can’t decide', async () => {
  const { world, arjun, meera, circle } = family
  const { first } = await twoAdmins(world)
  await bothParents(family, [circle])
  const post = { kind: 'post', id: await writes(family.appa.call, 'At the beach', [circle]) } as const
  await world.settle()
  must(await takeDown(meera.call, circle, post))
  must(await askAdmins(family.appa.call, (await onlyDown(family.appa.call, post)).id))
  const { id } = await onlyCase(first.call)
  world.change({ admins: [family.appa.id, arjun.id] })
  for (const { call } of [family.appa, arjun]) must(await startAdmin(call))
  expect(await casesOf(family.appa.call)).toEqual([])
  expect(await decide(family.appa.call, id, 'open')).toEqual(NOT_FOUND)
  expect(await onlyCase(arjun.call)).toMatchObject({ id, mayDecide: false, inYourCircle: true })
  expect(await decide(arjun.call, id, 'open')).toEqual(refused('not_yours_to_decide'))
})

it('30.19 The real report stays beside it, also afterwards. What is open about a child, or an order, comes first, and loses nothing.', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { first } = await twoAdmins(world)
  const post = await herPicture(family)
  must(await takeDown(meera.call, circle, post))
  must(await askAdmins(arjun.call, (await onlyDown(arjun.call, post)).id))
  expect(await report(appa.call, postOf(post.id))).toEqual(NOT_FOUND)
  must(await report(meera.call, postOf(post.id), 'child_sexual'))
  await world.settle()
  const [only, ...others] = await casesOf(first.call)
  expect([only?.why, others]).toEqual(['child', []])
  must(await decide(first.call, only?.id ?? '', 'open'))
  await world.settle()
  expect((await casesOf(first.call)).map(({ why }) => why)).toEqual(['taken_down'])
  expect(await seesIn(appa.call, circle)).toEqual([])

  const ordered = await herPicture(family, 'the rain')
  must(await takeOrder(first.call, postOf(ordered.id)))
  await world.settle()
  expect(await takeDown(meera.call, circle, ordered)).toEqual(NOT_FOUND)
})
