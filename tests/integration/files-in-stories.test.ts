import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Turn } from '@anvaya/shared'
import { createClosedFiles } from '../../api/src/core/safety/closed-files'
import type { Call } from '../../web/src/api/client'
import { asPort } from '../support/as-port'
import { PASSWORD, relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { closeAccount, closeCircle, goesForGood } from '../support/closing'
import { brings } from '../support/files-in-stories'
import { addSide, asks, says } from '../support/gatherings'
import { clearsAll, daysPass } from '../support/housekeeping'
import { deleteMedia, seeMedia, sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture, NOT_FOUND, report } from '../support/safety'
import { childAtHome } from '../support/taken-down'
import { writes } from '../support/timelines'

/** What comes with a question, an answer or a side goes where that goes. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
let paati: Someone
beforeEach(async () => {
  family = await childAtHome()
  paati = await relativeIn(family.world, family.circle, 'Kamala')
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

const photo = (by: Someone, of = 'the tree') =>
  sends(family.world, by.call, badPicture(of), { contentType: 'image/jpeg' })
const mayOpen = async (mediaId: string, ...people: Someone[]) =>
  Promise.all(people.map(async ({ call }) => (await seeMedia(call, mediaId)).ok))
/** Arjun asks Appa, and a photo of his is there with it. */
async function asksWith(...mediaIds: string[]) {
  const { world, arjun, appa, circle } = family
  await brings(world, ...mediaIds)
  const { thread } = must(await asks(arjun.call, circle, appa, 'Who is this?'))
  await world.settle()
  return thread.id
}
async function tellsWith(threadId: string, ...mediaIds: string[]): Promise<string> {
  await brings(family.world, ...mediaIds)
  const { id } = await says(family.appa.call, threadId, 'My brother.')
  await family.world.settle()
  return id
}
const isKept = async (mediaId: string) =>
  (await family.world.db.query('select 1 from media where id = $1 and deleted_at is null', [mediaId])).rows.length > 0
const turnsOf = async (call: Call, threadId: string): Promise<Turn[]> => {
  const seen = await call('seeThread', { threadId })
  return seen.ok ? seen.data.turns : []
}

describe('who may open it', () => {
  it('whoever may hear the question, the answer or the side, and nobody else', async () => {
    const { world, arjun, meera, appa, suresh } = family
    const [asked, told, beside] = [await photo(arjun), await photo(appa), await photo(meera)]
    const threadId = await asksWith(asked)
    expect(await mayOpen(asked, arjun, appa, paati, suresh)).toEqual([true, true, false, false])
    const storyId = await tellsWith(threadId, told)
    expect(await mayOpen(told, arjun, appa, paati, suresh)).toEqual([true, true, false, false])
    must(await arjun.call('confirmSpeaker', { turnId: storyId }))
    for (const id of [asked, told])
      expect(await mayOpen(id, arjun, appa, paati, suresh)).toEqual([true, true, true, false])
    await brings(world, beside)
    must(await addSide(meera.call, threadId, 'I was there too.'))
    await world.settle()
    expect(await mayOpen(beside, arjun, appa, paati, suresh)).toEqual([true, true, true, false])
  })

  it('no longer once the story is hidden in the circle, and links to it end', async () => {
    const { world, arjun, appa, circle } = family
    const told = await photo(appa)
    const turnId = await tellsWith(await asksWith(), told)
    must(await arjun.call('confirmSpeaker', { turnId }))
    const { url } = must(await seeMedia(paati.call, told))
    must(await arjun.call('takeOutStory', { circleId: circle.id, turnId }))
    await world.settle()
    expect(await mayOpen(told, appa, paati)).toEqual([true, false])
    expect(await world.files.open(url ?? '')).toBeNull()
  })

  it('nobody once a picture in it is reported, wherever else it is', async () => {
    const { world, arjun, meera, appa } = family
    const told = await photo(appa)
    const threadId = await asksWith()
    const turnId = await tellsWith(threadId, told)
    must(await arjun.call('confirmSpeaker', { turnId }))
    must(await report(meera.call, { kind: 'turn', id: turnId }, 'child_sexual'))
    await world.settle()
    expect(await mayOpen(told, arjun, paati, appa)).toEqual([false, false, false])
    expect((await turnsOf(arjun.call, threadId)).map(({ id }) => id)).not.toContain(turnId)
  })

  it('nor once an admin closes the same picture somewhere else', async () => {
    const { world, arjun, appa, circle } = family
    const threadId = await asksWith()
    const told = await photo(appa)
    await tellsWith(threadId, told)
    const post = await writes(arjun.call, 'Look', [circle], { mediaIds: [await photo(arjun)] })
    await world.settle()
    const { rows } = await world.db.query<{ path: string }>(
      'select path from media join post_media on media_id = media.id where post_id = $1',
      [post],
    )
    const closed = createClosedFiles(asPort(world.db, () => undefined, []))
    await closed.decide(rows[0]?.path ?? '', post, 'closed', null)
    await world.tick()
    expect(await turnsOf(arjun.call, threadId)).toHaveLength(1)
    expect(await mayOpen(told, arjun, appa)).toEqual([false, false])
  })
})

describe('how long it is kept', () => {
  it('for as long as the story, which it can’t leave by itself', async () => {
    const { world, arjun, appa } = family
    const told = await photo(appa)
    const turnId = await tellsWith(await asksWith(), told)
    await daysPass(world, 300)
    await clearsAll(world)
    expect(await deleteMedia(appa.call, told)).toEqual({ ok: false, error: 'media_in_use' })
    expect(await mayOpen(told, arjun)).toEqual([true])
    must(await appa.call('deleteTurn', { turnId }))
    await world.settle()
    expect(await isKept(told)).toBe(false)
  })

  it('until the last of two questions that have it is gone', async () => {
    const { world, arjun, appa } = family
    const [asked, told] = [await photo(arjun), await photo(appa)]
    const turnId = await tellsWith(await asksWith(asked), told)
    const other = await asksWith()
    await world.db.query(
      'insert into turn_media (turn_id, place, media_id) select id, 0, unnest($2::uuid[]) from turn where thread_id = $1 limit 1',
      [other, [told]],
    )
    must(await appa.call('deleteTurn', { turnId }))
    await world.settle()
    expect([await isKept(told), await isKept(asked)]).toEqual([true, true])
    must(await closeAccount(appa.call, { password: PASSWORD }))
    must(await closeAccount(arjun.call, { password: PASSWORD }))
    await world.settle()
    expect([await isKept(told), await isKept(asked)]).toEqual([false, false])
  })

  it('no longer than the circle', async () => {
    const { world, arjun, meera, appa, circle } = family
    const [asked, told] = [await photo(arjun), await photo(appa)]
    await tellsWith(await asksWith(asked), told)
    must(await closeCircle(arjun.call, circle, 'Raman family', { password: PASSWORD }))
    expect(await seeMedia(meera.call, told)).toEqual(NOT_FOUND)
    await goesForGood(world)
    expect([await isKept(told), await isKept(asked)]).toEqual([false, false])
  })
})
