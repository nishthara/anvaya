import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sendLetter, seeLetter } from '../support/letters'
import { webm } from '../support/made/webm'
import { sends } from '../support/media'
import { createMemory, put } from '../support/memories'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { childAtHome, downOf, letItBack, seeTakenDown, takeDown } from '../support/taken-down'
import { readsUnder, sendReply, under } from '../support/replies'
import { joins, seesIn, sharePost, writes } from '../support/timelines'
import type { Someone } from '../support/circles'

/** SPEC 30.16: a long film stays out like any other file. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

const [LONG, SHORT] = [31_234_567, 11_234_567]
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

const settles = async () => {
  await family.world.settle()
  await family.world.tick()
  await family.world.settle()
}
/** Each is another file, and only said to be this big. */
async function film(bytes = LONG, { call }: Someone = family.appa): Promise<string> {
  const mediaId = await sends(family.world, call, webm(), { kind: 'video', contentType: 'video/webm' })
  await family.world.db.query('update media set bytes = $2, print = null where id = $1', [mediaId, bytes])
  return mediaId
}
async function films(text: string, mediaId: string, who = family.appa, circle = family.circle): Promise<string> {
  const id = await writes(who.call, text, [circle], { mediaIds: [mediaId] })
  await settles()
  return id
}
async function goesOut(bytes = LONG): Promise<string> {
  const id = await films('The wedding', await film(bytes))
  must(await takeDown(family.meera.call, family.circle, { kind: 'post', id }))
  return id
}
const seen = () => seesIn(family.arjun.call, family.circle)

it('a long film stays out until its own yes', async () => {
  const { appa, meera } = family
  await goesOut()
  const id = await films('Once more', await film())
  expect(await seen()).toEqual([])
  expect(await downOf(appa.call, { kind: 'post', id })).toHaveLength(1)
  for (const { id: down } of must(await seeTakenDown(meera.call)).items) must(await letItBack(meera.call, down))
  await films('And again', await film())
  expect(await seen()).toEqual(['And again'])
})

it('so does one in a memory and in a letter to everyone', async () => {
  const { appa, arjun, circle } = family
  await goesOut()
  const letter = { to: 'everyone' as const, text: 'For all', mediaIds: [await film()] }
  const { id } = must(await sendLetter(appa.call, circle, letter))
  const memory = { title: 'The day', things: [put('media', await film())], circleIds: [circle.id] }
  must(await createMemory(appa.call, memory))
  await settles()
  expect((await seeLetter(arjun.call, id)).ok).toBe(false)
  expect(await seen()).toEqual([])
})

it('and in a reply', async () => {
  const { appa, arjun, circle } = family
  const to = under('post', await films('The garden', await film(LONG + 1, arjun), arjun))
  must(await sendReply(appa.call, circle, to, { mediaIds: [await film()] }))
  must(await sendReply(appa.call, circle, to, { text: 'How green' }))
  await settles()
  expect(await readsUnder(arjun, circle, to)).toHaveLength(2)
  await goesOut()
  expect(await readsUnder(arjun, circle, to)).toEqual(['How green'])
  const again = await sendReply(appa.call, circle, to, { mediaIds: [await film()] })
  expect(again).toMatchObject({ ok: false, error: 'taken_out' })
})

it('and one that comes from another circle', async () => {
  const { world, appa, circle, cousins } = family
  await joins(world, cousins, appa)
  const id = await films('For the cousins', await film(), appa, cousins)
  await goesOut()
  expect(await sharePost(appa.call, id, circle)).toMatchObject({ ok: false, error: 'taken_out' })
  expect(await seesIn(family.arjun.call, cousins)).toEqual(['For the cousins'])
})

it('the same one is taken out too', async () => {
  await films('The same day', await film())
  await goesOut()
  expect(await seen()).toEqual([])
})

it('another film, another author and another circle stay as they are', async () => {
  const { world, appa, arjun, meera, cousins } = family
  await joins(world, cousins, appa)
  await goesOut()
  await films('Another film', await film(LONG + 1))
  await films('Of Arjun', await film(LONG, arjun), arjun)
  await films('For the cousins', await film(), appa, cousins)
  expect((await seesIn(meera.call, family.circle)).toSorted()).toEqual(['Another film', 'Of Arjun'])
  expect(await seesIn(meera.call, cousins)).toEqual(['For the cousins'])
})

it('a short film is known by what is in it', async () => {
  const { world } = family
  await goesOut(SHORT)
  const other = await sends(world, family.appa.call, webm({ live: true }), {
    kind: 'video',
    contentType: 'video/webm',
  })
  await world.db.query('update media set bytes = $2 where id = $1', [other, SHORT])
  await films('The garden', other)
  expect(await seen()).toEqual(['The garden'])
})
