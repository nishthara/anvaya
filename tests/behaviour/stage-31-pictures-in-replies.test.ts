import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drops, NOTHING, WAIT, waitIsOver, watches } from '../support/calm'
import { closeAccount } from '../support/closing'
import { PASSWORD } from '../support/circles'
import type { Someone } from '../support/circles'
import { mp4 } from '../support/made/mp4'
import { opens, seeMedia, sends } from '../support/media'
import { createMemory } from '../support/memories'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, seeReplies, sendReply, speaks, under } from '../support/replies'
import { badPicture, NOT_FOUND, report } from '../support/safety'
import { childAtHome, letItBack, seeTakenDown, takeDown } from '../support/taken-down'
import { deletePost, writes } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/** Arjun and Meera run the family's circle, where Raman is too, and Meera's child is allowed there. */
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

const garden = async () => {
  const { world, arjun, circle } = family
  const id = await writes(arjun.call, 'The garden', [circle])
  await world.settle()
  return under('post', id)
}
const shows = ({ call }: Someone, seen: string, kind = 'picture') =>
  sends(family.world, call, badPicture(seen), { kind, contentType: 'image/jpeg' })
/** Whom this file opens for. */
async function opensFor(mediaId: string): Promise<string[]> {
  const { world, arjun, meera, appa, suresh } = family
  const names = []
  for (const [name, { call }] of Object.entries({ arjun, meera, appa, suresh })) {
    if ((await seeMedia(call, mediaId)).ok && (await opens(world, call, mediaId))) names.push(name)
  }
  return names
}
const isKept = async (mediaId: string) =>
  (await family.world.db.query('select 1 from media where id = $1 and deleted_at is null', [mediaId])).rows.length > 0

describe('31 photos, films and pages in a reply', () => {
  it('31.26 a reply holds a recording, words and up to nine photos, films and pages, in any combination', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { id: memory } = must(await createMemory(arjun.call, { title: 'The beach', circleIds: [circle.id] }))
    await world.settle()
    for (const to of [await garden(), under('memory', memory)]) {
      const recordingId = await speaks(world, appa)
      const film = await sends(world, appa.call, mp4(), { kind: 'video', contentType: 'video/mp4' })
      const mediaIds = [await shows(appa, 'the tree'), await shows(appa, 'a letter', 'page'), film]
      must(await sendReply(appa.call, circle, to, { text: 'I planted it', recordingId, mediaIds }))
      const page = await shows(meera, 'a recipe', 'page')
      must(await sendReply(meera.call, circle, to, { mediaIds: [page] }))
      await world.settle()
      const [first, second] = must(await seeReplies(arjun.call, circle, to)).items
      expect(first?.text).toBe('I planted it')
      expect(first?.media.map(({ id, kind }) => [id, kind])).toEqual([
        [recordingId, 'voice'],
        [mediaIds[0], 'picture'],
        [mediaIds[1], 'page'],
        [film, 'video'],
      ])
      expect(second).toMatchObject({ text: null, media: [{ id: page, kind: 'page' }] })
      for (const id of [recordingId, ...mediaIds, page]) expect(await opens(world, arjun.call, id)).not.toBeNull()
    }
  })

  it('31.27 nobody else finds anything of it before all that is in it was looked at, and nothing when one part can’t be shown', async () => {
    const { world, arjun, meera, appa, circle } = family
    const to = await garden()
    const hears = await watches(arjun.call)
    const recordingId = await speaks(world, meera)
    const [fine, bad] = [
      await shows(meera, 'the tree'),
      await sends(world, meera.call, badPicture(), { contentType: 'image/jpeg' }),
    ]
    must(await sendReply(meera.call, circle, to, { text: 'Lovely', recordingId, mediaIds: [fine, bad] }))
    const nobodyElse = async () => {
      for (const one of [arjun, appa]) expect(await readsUnder(one, circle, to)).toEqual([])
      for (const id of [recordingId, fine, bad]) {
        for (const { call } of [arjun, appa]) expect(await seeMedia(call, id)).toEqual(NOT_FOUND)
      }
      expect(await hears()).toMatchObject(NOTHING)
    }
    await nobodyElse()
    await world.settle()
    await nobodyElse()
    const [own] = must(await seeReplies(meera.call, circle, to)).items
    expect(own).toMatchObject({ text: 'Lovely', check: { status: 'held' } })
    expect(own?.media).toHaveLength(3)
  })

  it('31.28 its photos open for exactly those who find the reply, and go with it, whichever way it goes', async () => {
    const { world, arjun, meera, appa, circle, child } = family
    const sent = async (to: Awaited<ReturnType<typeof garden>>) => {
      const mediaId = await shows(meera, 'the tree')
      const { id } = must(await sendReply(meera.call, circle, to, { mediaIds: [mediaId] }))
      await world.settle()
      return { id, mediaId }
    }
    const to = await garden()
    const first = await sent(to)
    expect(await opensFor(first.mediaId)).toEqual(['arjun', 'meera', 'appa'])
    must(await report(appa.call, { kind: 'post', id: first.id }, 'other'))
    expect(await opensFor(first.mediaId)).toEqual(['arjun', 'meera'])
    must(await deletePost(meera.call, first.id))
    await world.settle()
    expect([await opensFor(first.mediaId), await isKept(first.mediaId)]).toEqual([[], false])

    // With what it stands under, and with the account of whoever shared that.
    const second = await sent(to)
    must(await deletePost(arjun.call, to.id))
    await world.settle()
    expect([await opensFor(second.mediaId), await isKept(second.mediaId)]).toEqual([[], false])
    const third = await sent(await garden())
    must(await closeAccount(arjun.call, { password: PASSWORD }))
    await world.settle()
    expect([await opensFor(third.mediaId), await isKept(third.mediaId)]).toEqual([[], false])

    // Under something for a child nobody else opens it while the reply waits.
    const hers = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
    await world.settle()
    world.change({ shareWaitMinutes: WAIT })
    const mediaId = await shows(appa, 'her shoes')
    must(await sendReply(appa.call, circle, under('post', hers), { mediaIds: [mediaId] }))
    await world.settle()
    expect(await opensFor(mediaId)).toEqual(['appa'])
    await waitIsOver(world)
    expect(await opensFor(mediaId)).toEqual(['meera', 'appa'])
  })

  it('31.29 a parent can take one out when it feels unsafe, uncomfortable or undesirable for their child, and the same photo stays out of that circle', async () => {
    const { world, arjun, meera, appa, circle } = family
    const [here, there] = [await garden(), await garden()]
    const hears = await watches(arjun.call)
    const mediaId = await shows(appa, 'the child')
    const { id } = must(await sendReply(appa.call, circle, here, { text: 'So tall', mediaIds: [mediaId] }))
    await world.settle()
    await hears()
    must(await takeDown(meera.call, circle, { kind: 'post', id }))
    expect(drops(await hears(), id)).toBe(true)
    expect([await opensFor(mediaId), await readsUnder(arjun, circle, here)]).toEqual([['appa'], []])
    const [own] = must(await seeReplies(appa.call, circle, here)).items
    expect(own?.takenDown).toMatchObject([{ circleId: circle.id }])

    // Sent anew, under something else and in a post.
    const again = await shows(appa, 'the child')
    must(await sendReply(appa.call, circle, there, { text: 'Look', mediaIds: [again] }))
    const posted = await shows(appa, 'the child')
    await writes(appa.call, 'Look here', [circle], { mediaIds: [posted] })
    await world.settle()
    expect([await opensFor(again), await opensFor(posted)]).toEqual([['appa'], ['appa']])
    expect(await readsUnder(arjun, circle, there)).toEqual([])

    const [down] = must(await seeTakenDown(meera.call)).items
    must(await letItBack(meera.call, down?.id ?? ''))
    expect(await opensFor(mediaId)).toEqual(['arjun', 'meera', 'appa'])
    expect(await readsUnder(arjun, circle, here)).toEqual(['So tall'])
    // The other one waits for a yes of its own, and she finds it.
    expect([await opensFor(again), await readsUnder(arjun, circle, there)]).toEqual([['appa'], []])
    const [next] = must(await seeTakenDown(meera.call)).items
    must(await letItBack(meera.call, next?.id ?? ''))
    expect([await opensFor(again), await readsUnder(arjun, circle, there)]).toEqual([
      ['arjun', 'meera', 'appa'],
      ['Look'],
    ])
  })
})
