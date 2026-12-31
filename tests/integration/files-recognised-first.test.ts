import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { membersOf, updateProfile } from '../support/circles'
import type { Someone } from '../support/circles'
import { sendLetter } from '../support/letters'
import { seeMedia, sends } from '../support/media'
import { createMemory, put } from '../support/memories'
import { NO_CITY } from '../support/named-family'
import type { TwoCircles } from '../support/parents'
import { appaTellsAStory, must } from '../support/people'
import { sendReply, speaks, under } from '../support/replies'
import { badPicture, decide, dispute, DOUBTFUL, onlyCase, twoAdmins } from '../support/safety'
import { childAtHome, letItBack, seeTakenDown, takeDown } from '../support/taken-down'
import { joins, seesIn, sharePost, writes } from '../support/timelines'
import { createWorld } from '../support/world'

/** A file is recognised first, wherever it is. SPEC 30.16 and 31.8 go by that. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/** Meera's child is there. Raman sends something, and Arjun is somebody else who would see it. */
let family: TwoCircles
let admin: Someone
beforeEach(async () => {
  family = await childAtHome()
  admin = (await twoAdmins(family.world)).first
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

const settles = async () => {
  await family.world.settle()
  await family.world.tick()
  await family.world.settle()
}
const photo = () => sends(family.world, family.appa.call, badPicture('the river'), { contentType: 'image/jpeg' })
const recording = () => speaks(family.world, family.appa)
const garden = async () => under('post', await writes(family.arjun.call, 'The garden', [family.circle]))
const replies = async (mediaId: string, text: string) => {
  const { id } = must(await sendReply(family.appa.call, family.circle, await garden(), { text, recordingId: mediaId }))
  return { kind: 'post', id } as const
}

interface Way {
  file: () => Promise<string>
  /** With a file that is already there. */
  shares: (mediaId: string, text: string) => Promise<Parameters<typeof dispute>[1]>
}
const WAYS: Record<string, Way> = {
  'a post': {
    file: photo,
    shares: async (mediaId, text) => ({
      kind: 'post',
      id: await writes(family.appa.call, text, [family.circle], { mediaIds: [mediaId] }),
    }),
  },
  'a letter to everyone': {
    file: photo,
    shares: async (mediaId, text) => {
      const { call } = family.appa
      const { id } = must(await sendLetter(call, family.circle, { to: 'everyone', text, mediaIds: [mediaId] }))
      return { kind: 'letter', id }
    },
  },
  'a memory': {
    file: photo,
    shares: async (mediaId, title) => {
      const memory = { title, things: [put('media', mediaId)], circleIds: [family.circle.id] }
      return { kind: 'memory', id: must(await createMemory(family.appa.call, memory)).id }
    },
  },
  'the picture beside a name': {
    file: photo,
    shares: async (pictureId, name) => {
      must(await updateProfile(family.appa.call, { ...NO_CITY, name, pictureId }))
      return { kind: 'person', id: family.appa.id }
    },
  },
  'a reply with a recording': {
    file: recording,
    shares: replies,
  },
  'a reply with a photo': {
    file: photo,
    shares: async (mediaId, text) => {
      const { id } = must(
        await sendReply(family.appa.call, family.circle, await garden(), { text, mediaIds: [mediaId] }),
      )
      return { kind: 'post', id }
    },
  },
}

const opens = async (mediaId: string) => (await seeMedia(family.arjun.call, mediaId)).ok
const hasFace = async () =>
  (await membersOf(family.arjun.call, family.circle)).some(
    ({ id, pictureId }) => id === family.appa.id && pictureId !== null,
  )
const isSeen = async (mediaId: string) => (await opens(mediaId)) || (await hasFace())

const isRecognised = async (mediaId: string) => {
  const { rows } = await family.world.db.query('select 1 from media where id = $1 and print is not null', [mediaId])
  return rows.length > 0
}

describe.each(Object.entries(WAYS))('%s', (_kind, way) => {
  it.each(['Look', `Look ${DOUBTFUL}`])('has its file recognised, with the words %s', async (words) => {
    const mediaId = await way.file()
    expect(await isRecognised(mediaId)).toBe(false)
    await way.shares(mediaId, words)
    await settles()
    expect(await isRecognised(mediaId)).toBe(true)
  })

  it.each([true, false])('opens with a yes once its file is recognised, readable at once: %s', async (isReadable) => {
    const { world, appa } = family
    const mediaId = await way.file()
    const what = await way.shares(mediaId, `Look ${DOUBTFUL}`)
    await settles()
    must(await dispute(appa.call, what))
    await settles()
    const { rows } = await world.db.query<{ path: string }>(
      'update media set print = null where id = $1 returning path',
      [mediaId],
    )
    const path = rows[0]?.path ?? ''
    if (!isReadable) world.files.unreadable.add(path)
    world.safety.asked = []
    must(await decide(admin.call, (await onlyCase(admin.call)).id, 'open'))
    expect([await isSeen(mediaId), await isRecognised(mediaId)]).toEqual([isReadable, isReadable])
    await settles()
    expect(await isSeen(mediaId)).toBe(isReadable)
    world.files.unreadable.delete(path)
    await world.db.query('update safety_check set next_try_at = now()')
    await settles()
    expect([await isSeen(mediaId), await isRecognised(mediaId)]).toEqual([true, true])
    expect(world.safety.asked).toEqual([])
  })
})

it('a post has its file recognised before it is shared with one more circle, and before it is taken out', async () => {
  const { world, meera, appa, circle, cousins } = family
  await joins(world, cousins, appa)
  const mediaId = await photo()
  const id = await writes(appa.call, 'The river', [circle], { mediaIds: [mediaId] })
  await settles()
  const forgets = () => world.db.query('update media set print = null where id = $1', [mediaId])
  await forgets()
  must(await sharePost(appa.call, id, cousins))
  expect(await isRecognised(mediaId)).toBe(true)
  await forgets()
  must(await takeDown(meera.call, circle, { kind: 'post', id }))
  expect(await isRecognised(mediaId)).toBe(true)
})

it.each(['takeDown', 'takeOutPost'] as const)('a file from before is recognised first, by %s', async (how) => {
  const { world, meera, appa, circle } = family
  const [one, other] = [await photo(), await photo()]
  const id = await writes(appa.call, 'The river', [circle], { mediaIds: [one] })
  await writes(appa.call, 'The same river', [circle], { mediaIds: [other] })
  await writes(appa.call, 'The garden', [circle])
  await settles()
  await world.db.query('update media set print = null')
  world.safety.asked = []
  must(
    await (how === 'takeDown'
      ? takeDown(meera.call, circle, { kind: 'post', id })
      : meera.call('takeOutPost', { circleId: circle.id, postId: id })),
  )
  expect(await seesIn(meera.call, circle)).toEqual(['The garden'])
  expect([await isRecognised(one), await isRecognised(other)]).toEqual([true, true])
  expect(world.safety.asked).toEqual([])
})

it('a memory with many photos has every one of them recognised before it is taken out', async () => {
  const { world, meera, appa, circle } = family
  const sent = (each: number) =>
    sends(world, appa.call, badPicture(`the river ${String(each)}`), { contentType: 'image/jpeg' })
  const photos: string[] = []
  for (let each = 1; each <= 11; each += 1) photos.push(await sent(each))
  const things = photos.map((mediaId) => put('media', mediaId))
  const { id } = must(await createMemory(appa.call, { title: 'The river', things, circleIds: [circle.id] }))
  await settles()
  await world.db.query('update media set print = null')
  must(await takeDown(meera.call, circle, { kind: 'memory', id }))
  for (let each = 1; each <= 11; each += 1)
    await writes(appa.call, `Again ${String(each)}`, [circle], { mediaIds: [await sent(each)] })
  await settles()
  expect(await seesIn(meera.call, circle)).toEqual([])
  expect(await Promise.all(photos.map(isRecognised))).toEqual(photos.map(() => true))
})

it.each(['Raman', `Raman ${DOUBTFUL}`])(
  'a picture from before beside a name stays hidden there until one is chosen anew, for %s',
  async (name) => {
    const { world, meera, appa, circle } = family
    const chooses = async (pictureId: string, called = 'Raman') => {
      must(await updateProfile(appa.call, { ...NO_CITY, name: called, pictureId }))
      await settles()
    }
    const face = await photo()
    await chooses(face)
    await chooses(face, name)
    const id = await writes(appa.call, 'The river', [circle], { mediaIds: [await photo()] })
    await settles()
    await world.db.query('update media set print = null')
    expect(await hasFace()).toBe(true)
    must(await takeDown(meera.call, circle, { kind: 'post', id }))
    expect(await hasFace()).toBe(false)
    for (const down of must(await seeTakenDown(meera.call)).items) must(await letItBack(meera.call, down.id))
    expect(await hasFace()).toBe(false)
    await chooses(await photo())
    expect(await hasFace()).toBe(true)
  },
)

it('a recording that AI writes down is recognised like any other', async () => {
  const world = await createWorld()
  await appaTellsAStory(world, false)
  await world.settle()
  expect(world.ai.calls).toContain('transcribe')
  const { rows } = await world.db.query('select status, print is not null as "isRecognised" from media')
  expect(rows).toEqual([{ status: 'ready', isRecognised: true }])
})
