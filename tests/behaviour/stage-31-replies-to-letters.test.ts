import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drops, minutesUntil, NOTHING, waitIsOver, WAIT, watches } from '../support/calm'
import { leaveCircle, PASSWORD, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import { closeAccount, closeCircle, goesForGood } from '../support/closing'
import { hoursPass } from '../support/events'
import {
  livesIn,
  removeLetter,
  sendLetter,
  seeLetter,
  takeBack,
  timelineOf,
  writeTo,
  writeToAll,
  CHENNAI,
} from '../support/letters'
import { seeMedia, sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, replies, seeReplies, sendReply, speaks, under } from '../support/replies'
import { badPicture, casesOf, NOT_FOUND, report, twoAdmins } from '../support/safety'
import { childAtHome } from '../support/taken-down'
import { deletePost } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/** Arjun and Meera run the family's circle, where Raman is too. */
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const isKept = async (table: 'post' | 'media', id: string) =>
  (
    await family.world.db.query(
      `select 1 from ${table} where id = $1 ${table === 'media' ? 'and deleted_at is null' : ''}`,
      [id],
    )
  ).rows.length > 0
const settles = async () => {
  await family.world.settle()
  await family.world.tick()
  await family.world.settle()
}

/** Arjun to Raman alone. */
async function toAppa() {
  const { arjun, appa, circle } = family
  const { id } = must(await writeTo(arjun.call, circle, appa, 'For you alone'))
  await settles()
  return { id, to: under('letter', id) }
}
async function toAll() {
  const { arjun, circle } = family
  const { id } = must(await writeToAll(arjun.call, circle, 'To all of you'))
  await settles()
  return { id, to: under('letter', id) }
}
/** With a voice and a photo. */
async function answers(by: Someone, to: ReturnType<typeof under>, text = 'Lovely') {
  const { world, circle } = family
  const recordingId = await speaks(world, by)
  const photoId = await sends(world, by.call, badPicture('the tree'), { contentType: 'image/jpeg' })
  const { id } = must(await sendReply(by.call, circle, to, { text, recordingId, mediaIds: [photoId] }))
  await settles()
  return { id, files: [recordingId, photoId] }
}
const entryOf = async ({ call }: Someone, id: string) =>
  (await timelineOf(call)).items.find(({ letter }) => letter?.id === id)

describe('31 replies to a letter', () => {
  it('31.30 a letter to one person is answered between the two, and nobody else learns of it', async () => {
    const { arjun, meera, appa, circle } = family
    const { first } = await twoAdmins(family.world)
    const { id, to } = await toAppa()
    const hears = await watches(meera.call)
    const before = JSON.stringify((await timelineOf(meera.call)).items)
    const said = await answers(appa, to)
    await replies(family.world, arjun, circle, to, 'I miss you')
    for (const one of [arjun, appa]) {
      expect(await readsUnder(one, circle, to)).toEqual(['Lovely', 'I miss you'])
      for (const file of said.files) expect((await seeMedia(one.call, file)).ok).toBe(true)
    }

    // Meera runs the circle.
    expect(await readsUnder(meera, circle, to)).toBe('not_found')
    expect(await sendReply(meera.call, circle, to, { text: 'And I' })).toEqual(NOT_FOUND)
    for (const file of said.files) expect(await seeMedia(meera.call, file)).toEqual(NOT_FOUND)
    expect(await meera.call('takeOutPost', { circleId: circle.id, postId: said.id })).toEqual(NOT_FOUND)
    expect(await meera.call('takeDown', { circleId: circle.id, what: { kind: 'post', id: said.id } })).toEqual(
      NOT_FOUND,
    )
    expect(await report(meera.call, { kind: 'post', id: said.id })).toEqual(NOT_FOUND)
    expect(await hears()).toMatchObject(NOTHING)
    expect(JSON.stringify((await timelineOf(meera.call)).items)).toBe(before)
    const circles = must(await meera.call('seeCircles', {})).items
    expect(circles.map(({ hasNew }) => hasNew)).toEqual(circles.map(() => false))
    expect((await entryOf(arjun, id))?.id).toBe(id)

    must(await report(arjun.call, { kind: 'post', id: said.id }, 'threats'))
    await settles()
    expect(await readsUnder(arjun, circle, to)).toEqual(['I miss you'])
    expect(await casesOf(first.call)).toMatchObject([
      { kind: 'post', replyTo: null, isReplyToLetter: true, mayDecide: true },
    ])
  })

  it('31.31 under a letter to everyone, whoever has it finds what is said there, and only once it has reached them', async () => {
    const { world, arjun, meera, appa, suresh, circle } = family
    const { to } = await toAll()
    await answers(appa, to)
    for (const one of [arjun, meera, appa]) expect(await readsUnder(one, circle, to)).toEqual(['Lovely'])
    expect(await readsUnder(suresh, circle, to)).toBe('not_found')

    // On a day: nobody answers one that is still on its way, not even whoever sent it.
    for (const [name, { call }] of Object.entries({ Arjun: arjun, Meera: meera, Raman: appa }))
      await livesIn(call, name, CHENNAI)
    const at = new Date(Date.now() + 2 * 86_400_000).toISOString()
    const { id } = must(await writeToAll(arjun.call, circle, 'For Friday', { at }))
    await settles()
    const later = under('letter', id)
    for (const { call } of [arjun, appa]) {
      expect(await sendReply(call, circle, later, { text: 'So soon' })).toEqual(NOT_FOUND)
      expect(await seeReplies(call, circle, later)).toEqual(NOT_FOUND)
    }
    await world.db.query('update letter_delivery set lands_at = now() where letter_id = $1 and person_id = $2', [
      id,
      appa.id,
    ])
    await settles()
    await replies(world, appa, circle, later, 'It is here')
    expect(await readsUnder(arjun, circle, later)).toEqual(['It is here'])
    // It hasn't reached Meera.
    expect(await readsUnder(meera, circle, later)).toBe('not_found')
    await world.db.query('update letter_delivery set lands_at = now() where letter_id = $1', [id])
    await settles()
    expect(await readsUnder(meera, circle, later)).toEqual(['It is here'])
  })

  it('31.32 whoever removes their letter finds no replies any more, the other still does, and with the last one all of it goes', async () => {
    const { arjun, appa, circle } = family
    const { id, to } = await toAppa()
    const said = await answers(appa, to)
    const hears = await watches(appa.call)
    must(await removeLetter(appa.call, id))
    expect(drops(await hears(), id)).toBe(true)
    expect(await readsUnder(appa, circle, to)).toBe('not_found')
    expect(await readsUnder(arjun, circle, to)).toEqual(['Lovely'])
    must(await removeLetter(arjun.call, id))
    await settles()
    expect(await isKept('post', said.id)).toBe(false)
    for (const file of said.files) expect(await isKept('media', file)).toBe(false)
  })

  it('31.33 what was said under a letter goes with the circle, and with the account of whoever wrote the letter', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { id, to } = await toAppa()
    const said = await answers(appa, to)
    const toMeera = must(await writeTo(meera.call, circle, appa, 'From Meera')).id
    await settles()
    const other = await answers(appa, under('letter', toMeera))
    must(await closeAccount(arjun.call, { password: PASSWORD }))
    await settles()
    expect([await isKept('post', said.id), await isKept('media', said.files[1] ?? '')]).toEqual([false, false])
    expect(await readsUnder(appa, circle, to)).toBe('not_found')
    expect((await seeLetter(appa.call, id)).ok).toBe(false)

    must(await closeCircle(meera.call, circle, 'Raman family', { password: PASSWORD }))
    await goesForGood(world)
    await settles()
    // The letter itself stays with both.
    expect(must(await seeLetter(appa.call, toMeera)).text).toBe('From Meera')
    expect(await readsUnder(appa, circle, under('letter', toMeera))).toBe('not_found')
    expect([await isKept('post', other.id), await isKept('media', other.files[1] ?? '')]).toEqual([false, false])
  })

  it('31.34 under a letter to one person nobody answers once the other has left, and what was said there stays with whoever is there', async () => {
    const { arjun, meera, appa, circle } = family
    const { to } = await toAppa()
    const said = await answers(appa, to)
    must(await setRole(arjun.call, circle, meera.id, 'core'))
    must(await leaveCircle(appa.call, circle))
    expect(await readsUnder(appa, circle, to)).toBe('not_found')
    expect(await readsUnder(arjun, circle, to)).toEqual(['Lovely'])
    expect(await sendReply(arjun.call, circle, to, { text: 'Are you there?' })).toEqual(NOT_FOUND)
    must(await deletePost(appa.call, said.id))
    expect(await readsUnder(arjun, circle, to)).toEqual([])
  })

  it('31.35 under a letter for a child a reply opens after a while, and one that was taken back has none', async () => {
    const { world, arjun, meera, appa, circle, child } = family
    const about = { to: 'everyone' as const, text: 'Her first steps', forChildId: child.id }
    const { id } = must(await sendLetter(meera.call, circle, about))
    await settles()
    world.change({ shareWaitMinutes: WAIT })
    const to = under('letter', id)
    const hears = await watches(arjun.call)
    const { opensAt } = must(await sendReply(appa.call, circle, to, { text: 'So soon' }))
    expect(minutesUntil(opensAt)).toBeCloseTo(WAIT, 0)
    await world.settle()
    expect(await readsUnder(arjun, circle, to)).toEqual([])
    expect(await hears()).toMatchObject(NOTHING)
    await waitIsOver(world)
    expect(await readsUnder(arjun, circle, to)).toEqual(['So soon'])

    const { id: other } = must(await sendLetter(meera.call, circle, about))
    await world.settle()
    expect(await sendReply(meera.call, circle, under('letter', other), { text: 'Wait' })).toEqual(NOT_FOUND)
    must(await takeBack(meera.call, other))
    expect(await readsUnder(meera, circle, under('letter', other))).toBe('not_found')
  })

  it('31.36 a letter comes up again when it is answered, and is new until it is opened, for those who have it', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { id, to } = await toAppa()
    must(await appa.call('markSeen', { what: { kind: 'letter', id } }))
    await hoursPass(world.db, 1, ['letter', 'letter_delivery'])
    must(await writeToAll(arjun.call, circle, 'Newer'))
    await settles()
    await replies(world, appa, circle, to, 'Thank you')
    const [first] = (await timelineOf(arjun.call)).items
    expect(first).toMatchObject({ id, isNew: true, lastReply: { from: { personId: appa.id }, isThingNew: false } })
    expect(await entryOf(meera, id)).toBeUndefined()
    must(await arjun.call('markSeen', { what: { kind: 'letter', id } }))
    expect(await entryOf(arjun, id)).toMatchObject({ isNew: false })
    expect(await entryOf(appa, id)).toMatchObject({ isNew: false })
  })
})
