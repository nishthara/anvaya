import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drops, minutesUntil, WAIT, waitIsOver, watches } from '../support/calm'
import { leaveCircle, PASSWORD } from '../support/circles'
import { closeAccount, closeCircle, goesForGood } from '../support/closing'
import { addToJustMe, inJustMe, mine } from '../support/just-me'
import { opens, seeMedia, sends } from '../support/media'
import { createMemory, deleteMemory, put } from '../support/memories'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, replies, seeReplies, sendReply, speaks, under } from '../support/replies'
import {
  badPicture,
  block,
  casesOf,
  decide,
  NOT_FOUND,
  onlyCase,
  report,
  twoAdmins,
  unblock,
  WAR,
} from '../support/safety'
import { childAtHome } from '../support/taken-down'
import {
  changePost,
  deletePost,
  seePost,
  seePosts,
  sees,
  seesIn,
  sharePost,
  unsharePost,
  writes,
} from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/** Arjun and Meera run the family's circle, where Raman is too. Arjun is also with Suresh in Meera's other one. */
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const refused = (error: string) => ({ ok: false, error })

/** Arjun's words, in both circles. */
async function garden() {
  const { world, arjun, circle, cousins } = family
  const id = await writes(arjun.call, 'The garden', [circle, cousins])
  await world.settle()
  return { id, to: under('post', id) }
}
const beach = async () => {
  const { world, arjun, circle } = family
  const { id } = must(await createMemory(arjun.call, { title: 'The beach', circleIds: [circle.id] }))
  await world.settle()
  return { id, to: under('memory', id) }
}

describe('31 replies to a post or a memory', () => {
  it('31.1 whoever sees something in a circle can answer it with words, a recording or both, and everybody who sees it there finds that below it', async () => {
    const { world, arjun, meera, appa, circle } = family
    for (const { to } of [await garden(), await beach()]) {
      await replies(world, appa, circle, to, 'I planted that')
      const recordingId = await speaks(world, meera)
      const said = must(await sendReply(meera.call, circle, to, { text: 'So did I', recordingId }))
      expect(said).toMatchObject({ circleId: circle.id, author: { personId: meera.id }, media: [{ kind: 'voice' }] })
      await world.settle()
      for (const one of [arjun, meera, appa]) {
        expect(await readsUnder(one, circle, to)).toEqual(['I planted that', 'So did I'])
        expect(await opens(world, one.call, recordingId)).not.toBeNull()
      }
    }
  })

  it('31.2 a reply is in one circle, and nobody in another one learns that it is there', async () => {
    const { world, arjun, meera, suresh, circle, cousins } = family
    const { id, to } = await garden()
    const hears = await watches(suresh.call)
    const recordingId = await speaks(world, meera)
    const said = must(await sendReply(meera.call, circle, to, { recordingId }))
    await world.settle()
    expect(await readsUnder(suresh, cousins, to)).toEqual([])
    expect(await readsUnder(suresh, circle, to)).toBe('not_found')
    expect(await seeMedia(suresh.call, recordingId)).toEqual(NOT_FOUND)
    expect(await report(suresh.call, { kind: 'post', id: said.id })).toEqual(NOT_FOUND)
    expect(await hears()).toMatchObject({ startAnew: false, gone: [], hasNew: false })
    must(await leaveCircle(arjun.call, circle))
    expect(await readsUnder(arjun, circle, to)).toBe('not_found')
    expect(await seeMedia(arjun.call, recordingId)).toEqual(NOT_FOUND)
    expect(must(await seePost(arjun.call, id)).id).toBe(id)
  })

  it('31.3 it is there for as long as what it stands under is, and once more when that is shared again', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { id, to } = await garden()
    const recordingId = await speaks(world, meera)
    const said = must(await sendReply(meera.call, circle, to, { text: 'Lovely', recordingId }))
    await world.settle()
    const hears = await watches(appa.call)
    must(await unsharePost(arjun.call, id, circle))
    expect(drops(await hears(), said.id)).toBe(true)
    for (const one of [arjun, meera, appa]) expect(await readsUnder(one, circle, to)).toBe('not_found')
    for (const one of [arjun, appa]) expect(await seeMedia(one.call, recordingId)).toEqual(NOT_FOUND)
    must(await sharePost(arjun.call, id, circle))
    await world.settle()
    for (const one of [arjun, meera, appa]) expect(await readsUnder(one, circle, to)).toEqual(['Lovely'])
  })

  it('31.4 it is looked at before others see it, and a report is about the reply alone', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { first, second } = await twoAdmins(world)
    const { id, to } = await garden()
    const held = must(await sendReply(meera.call, circle, to, { text: WAR }))
    await world.settle()
    expect(await readsUnder(appa, circle, to)).toEqual([])
    const [own] = must(await seeReplies(meera.call, circle, to)).items
    expect(own?.check).toMatchObject({ status: 'held' })
    must(await deletePost(meera.call, held.id))

    const said = await replies(world, meera, circle, to, 'Just you wait')
    must(await report(appa.call, { kind: 'post', id: said }, 'threats'))
    await world.settle()
    expect(await readsUnder(appa, circle, to)).toEqual([])
    expect(await readsUnder(arjun, circle, to)).toEqual(['Just you wait'])
    expect(await seesIn(appa.call, circle)).toEqual(['The garden'])
    for (const { call } of [first, second]) {
      expect(await casesOf(call)).toMatchObject([
        { kind: 'post', why: 'reported', replyTo: 'post', isReplyToLetter: false, mayDecide: true },
      ])
    }
    must(await decide(first.call, (await onlyCase(first.call)).id, 'closed'))
    expect(await readsUnder(arjun, circle, to)).toEqual([])
    expect(must(await seePost(appa.call, id)).text).toBe('The garden')
  })

  it('31.5 it can’t be changed, shared or put anywhere else, and stands in no list of its writer’s', async () => {
    const { world, arjun, meera, circle, cousins } = family
    const { to } = await garden()
    const said = await replies(world, meera, circle, to, 'Lovely')
    expect(await changePost(meera.call, said, { text: 'Awful' })).toEqual(NOT_FOUND)
    expect(await sharePost(meera.call, said, cousins)).toEqual(NOT_FOUND)
    expect(await unsharePost(meera.call, said, circle)).toEqual(NOT_FOUND)
    expect(await seePost(meera.call, said)).toEqual(NOT_FOUND)
    expect(await addToJustMe(meera.call, mine('post', said))).toEqual(NOT_FOUND)
    expect(await meera.call('markSeen', { what: { kind: 'post', id: said } })).toEqual(NOT_FOUND)
    expect(await createMemory(meera.call, { title: 'Mine', things: [put('post', said)] })).toEqual(
      refused('invalid_request'),
    )
    expect(must(await seePosts(meera.call)).items).toEqual([])
    expect(must(await seePosts(meera.call, { private: true })).items).toEqual([])
    expect(await inJustMe(meera.call)).toEqual([])
    expect(await sees(meera.call)).toEqual(['The garden'])
    expect(await sendReply(arjun.call, circle, under('post', said), { text: 'Thank you' })).toEqual(NOT_FOUND)
    expect(await deletePost(arjun.call, said)).toEqual(NOT_FOUND)
    must(await deletePost(meera.call, said))
    expect(await readsUnder(arjun, circle, to)).toEqual([])
  })

  it('31.6 under something for a child it opens after a while, and until then whoever sent it can delete it', async () => {
    const { world, arjun, meera, appa, circle, child } = family
    const id = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
    await world.settle()
    world.change({ shareWaitMinutes: WAIT })
    const to = under('post', id)
    const hears = await watches(arjun.call)
    const first = must(await sendReply(appa.call, circle, to, { text: 'So soon' }))
    expect(minutesUntil(first.opensAt)).toBeCloseTo(WAIT, 0)
    const second = must(await sendReply(appa.call, circle, to, { text: 'Well done' }))
    await world.settle()
    await world.tick()
    expect(await readsUnder(appa, circle, to)).toEqual(['So soon', 'Well done'])
    expect(await readsUnder(arjun, circle, to)).toEqual([])
    expect(await hears()).toMatchObject({ gone: [], hasNew: false })
    must(await deletePost(appa.call, first.id))
    expect(await hears()).toMatchObject({ gone: [], hasNew: false })
    await waitIsOver(world)
    expect(await hears()).toMatchObject({ hasNew: true })
    expect(await readsUnder(arjun, circle, to)).toEqual(['Well done'])
    const [only] = must(await seeReplies(appa.call, circle, to)).items
    expect(only).toMatchObject({ id: second.id })
    expect(only).not.toHaveProperty('opensAt')
  })

  it('31.7 whoever blocked somebody doesn’t see their replies, and nobody is told', async () => {
    const { world, meera, appa, circle } = family
    const { to } = await garden()
    await replies(world, meera, circle, to, 'Lovely')
    must(await block(appa.call, meera))
    expect(await readsUnder(appa, circle, to)).toEqual([])
    expect(await readsUnder(meera, circle, to)).toEqual(['Lovely'])
    must(await unblock(appa.call, meera))
    expect(await readsUnder(appa, circle, to)).toEqual(['Lovely'])
  })

  it('31.9 whoever has left finds nothing there, and can still delete what they said', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { to } = await garden()
    const said = await replies(world, appa, circle, to, 'Lovely')
    must(await leaveCircle(appa.call, circle))
    expect(await readsUnder(appa, circle, to)).toBe('not_found')
    expect(await sendReply(appa.call, circle, to, { text: 'Bye' })).toEqual(NOT_FOUND)
    for (const one of [arjun, meera]) expect(await readsUnder(one, circle, to)).toEqual(['Lovely'])
    must(await deletePost(appa.call, said))
    expect(await readsUnder(arjun, circle, to)).toEqual([])
  })

  it('31.10 with what it stands under it goes too, and its recording, whichever way that goes', async () => {
    for (const what of ['the post', 'the memory', 'the account', 'the account with a memory', 'the circle']) {
      family = await childAtHome()
      const { world, arjun, meera, circle } = family
      const { id, to } = what.endsWith('memory') ? await beach() : await garden()
      const recordingId = await speaks(world, meera)
      const said = must(await sendReply(meera.call, circle, to, { recordingId }))
      await world.settle()
      if (what === 'the post') must(await deletePost(arjun.call, id))
      if (what === 'the memory') must(await deleteMemory(arjun.call, id))
      if (what.startsWith('the account')) must(await closeAccount(arjun.call, { password: PASSWORD }))
      if (what === 'the circle') {
        must(await closeCircle(meera.call, circle, 'Raman family', { password: PASSWORD }))
        await goesForGood(world)
      }
      await world.settle()
      const left = async (sql: string, of: string) => (await world.db.query(sql, [of])).rows.length
      expect([what, await left('select 1 from post where id = $1', said.id)]).toEqual([what, 0])
      expect([what, await left('select 1 from media where id = $1 and deleted_at is null', recordingId)]).toEqual([
        what,
        0,
      ])
      expect(world.problems).toEqual([])
    }
  })

  it('31.11 sent twice it is one reply, with only their own files in it, each in its place, and only under what they can see', async () => {
    const { world, arjun, meera, suresh, circle } = family
    const { to } = await garden()
    const sendId = crypto.randomUUID()
    const first = must(await sendReply(meera.call, circle, to, { text: 'Lovely', sendId }))
    expect(must(await sendReply(meera.call, circle, to, { text: 'Lovely', sendId })).id).toBe(first.id)
    expect(await sendReply(meera.call, circle, to, { text: 'Awful', sendId })).toEqual(refused('already_sent'))
    await world.settle()
    expect(await readsUnder(arjun, circle, to)).toEqual(['Lovely'])

    const shows = (call: typeof meera.call) =>
      sends(world, call, badPicture('the garden'), { contentType: 'image/jpeg' })
    const INVALID = refused('invalid_request')
    const picture = await shows(meera.call)
    expect(await sendReply(meera.call, circle, to, { recordingId: picture })).toEqual(INVALID)
    const [voice, second] = [await speaks(world, meera), await speaks(world, meera)]
    expect(await sendReply(meera.call, circle, to, { mediaIds: [voice] })).toEqual(INVALID)
    expect(await sendReply(meera.call, circle, to, { recordingId: voice, mediaIds: [second] })).toEqual(INVALID)
    expect(await sendReply(meera.call, circle, to, { mediaIds: [await shows(arjun.call)] })).toEqual(INVALID)
    expect(await sendReply(meera.call, circle, to, { mediaIds: [picture, picture] })).toEqual(INVALID)
    expect(await sendReply(meera.call, circle, to, { mediaIds: [] })).toEqual(INVALID)
    const tooMany = Array.from({ length: 10 }, () => crypto.randomUUID())
    expect(await sendReply(meera.call, circle, to, { mediaIds: tooMany })).toEqual(INVALID)
    must(await sendReply(meera.call, circle, to, { mediaIds: [picture] }))
    // It is in a reply already.
    expect(await sendReply(meera.call, circle, to, { mediaIds: [picture] })).toEqual(INVALID)
    expect(await sendReply(meera.call, circle, to, { recordingId: await speaks(world, arjun) })).toEqual(INVALID)
    expect(await sendReply(meera.call, circle, to)).toEqual(INVALID)
    expect(await sendReply(meera.call, circle, { kind: 'thread', id: to.id }, { text: 'Hm' })).toEqual(INVALID)
    expect(await sendReply(suresh.call, circle, to, { text: 'Hello' })).toEqual(NOT_FOUND)
    const own = await writes(arjun.call, 'Only for me')
    expect(await sendReply(arjun.call, circle, under('post', own), { text: 'Yes' })).toEqual(NOT_FOUND)
    expect(await sendReply(meera.call, circle, under('post', own), { text: 'Yes' })).toEqual(NOT_FOUND)
  })

  it('31.12 at most 50 a day, and a long list comes a page at a time, each with the oldest first', async () => {
    const { world, arjun, appa, meera, circle } = family
    const { to } = await garden()
    for (let each = 1; each <= 50; each += 1) must(await sendReply(appa.call, circle, to, { text: String(each) }))
    expect(await sendReply(appa.call, circle, to, { text: 'More' })).toEqual(refused('too_many_tries'))
    await replies(world, meera, circle, to, 'Mine')
    const last = must(await seeReplies(arjun.call, circle, to, { limit: 3 }))
    expect(last.items.map(({ text }) => text)).toEqual(['49', '50', 'Mine'])
    const before = must(await seeReplies(arjun.call, circle, to, { limit: 48, before: last.next }))
    expect(before.items.map(({ text }) => text)).toEqual(Array.from({ length: 48 }, (_, at) => String(at + 1)))
    expect(before.next).toBeNull()
  })
})
