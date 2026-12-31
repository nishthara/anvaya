import { beforeEach, describe, expect, it, vi } from 'vitest'
import { membersOf, updateProfile } from '../support/circles'
import { seeLetter, sendLetter } from '../support/letters'
import { opens, seeMedia, sends } from '../support/media'
import { brings } from '../support/files-in-stories'
import { asks } from '../support/gatherings'
import { createMemory, put, seeMemory } from '../support/memories'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture, decide, twoAdmins } from '../support/safety'
import { askAdmins, childAtHome, herPicture, letItBack, onlyDown, takeDown } from '../support/taken-down'
import { seePost, writes } from '../support/timelines'

/** SPEC 30.16: what was taken out of a circle comes back there through no door that a file has. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})

/** Shows this file of Arjun's to everybody in the circle, and says whether Appa finds it there. */
type Door = (mediaId: string) => Promise<() => Promise<boolean>>

const DOORS: Record<string, Door> = {
  'post_media.media_id': async (id) => {
    const post = await writes(family.arjun.call, 'Look', [family.circle], { mediaIds: [id] })
    return async () => (await seePost(family.appa.call, post)).ok
  },
  'letter_media.media_id': async (id) => {
    const letter = { to: 'everyone' as const, text: 'Look', mediaIds: [id], sendAs: 'now' }
    const sent = must(await sendLetter(family.arjun.call, family.circle, letter))
    return async () => (await seeLetter(family.appa.call, sent.id)).ok
  },
  'memory_thing.media_id': async (id) => {
    const about = { title: 'One', text: null, happened: null, circleIds: [family.circle.id] }
    const memory = must(await createMemory(family.arjun.call, { ...about, things: [put('media', id)] }))
    return async () => (await seeMemory(family.appa.call, memory.id)).ok
  },
  'turn_media.media_id': async (id) => {
    const { world, arjun, appa, circle } = family
    await brings(world, id)
    const { thread } = must(await asks(arjun.call, circle, appa, 'Who is this?'))
    return async () => {
      const seen = await appa.call('seeThread', { threadId: thread.id })
      return seen.ok && seen.data.turns.length > 0
    }
  },
  'person.picture_id': async (pictureId) => {
    const me = { name: 'Arjun', language: 'en-IN', city: null, timeZone: null, pictureId }
    must(await updateProfile(family.arjun.call, me))
    return async () => {
      const members = await membersOf(family.appa.call, family.circle)
      return members.some(({ id, pictureId: face }) => id === family.arjun.id && face !== null)
    }
  },
}

/** Where else a file is written down, and why no circle gets it from there. */
const NO_DOORS: Record<string, string> = {
  'person.wanted_picture_id': 'Only its owner sees it, until it was looked at and is their picture_id.',
  'letter_draft_media.media_id': 'Only its writer sees a draft.',
  'voice.media_id': 'Nobody hears a sample. Readings are made from it.',
  'turn.audio_path':
    'A voice alone. 30.14: a parent takes none down, and takeOutStory is for whoever runs the circle. With files beside it, it goes where they go.',
}

const settles = async () => {
  await family.world.settle()
  await family.world.tick()
  await family.world.settle()
}
const picture = () => sends(family.world, family.arjun.call, badPicture('the garden'), { contentType: 'image/jpeg' })

it('knows every place where a file of somebody’s is', async () => {
  const { rows } = await family.world.db.query<{ place: string }>(
    `select constrained.conrelid::regclass || '.' || attname as place
       from pg_constraint constrained join pg_attribute on attrelid = conrelid and attnum = any(conkey)
      where contype = 'f' and confrelid = 'media'::regclass
     union select table_name || '.' || column_name from information_schema.columns
      where table_schema = 'public' and column_name in ('audio_path', 'picture_path', 'media_path', 'file_id')`,
  )
  const places = rows.map(({ place }) => place).toSorted()
  // A new one is a door, or says here why it is none.
  expect(places).toEqual([...Object.keys(DOORS), ...Object.keys(NO_DOORS)].toSorted())
})

describe.each(Object.entries(DOORS))('%s', (_place, door) => {
  it('is open before, and closed for a picture that was taken out', async () => {
    const { world, meera, appa, circle } = family
    const post = await herPicture(family)
    const before = await picture()
    const isThere = await door(before)
    await settles()
    expect(await isThere()).toBe(true)
    expect(await opens(world, appa.call, before)).not.toBeNull()
    must(await takeDown(meera.call, circle, post))
    expect([await isThere(), (await seeMedia(appa.call, before)).ok]).toEqual([false, false])
  })

  it('stays closed for the same picture sent anew', async () => {
    const { meera, appa, circle } = family
    must(await takeDown(meera.call, circle, await herPicture(family)))
    const anew = await picture()
    const isThere = await door(anew)
    await settles()
    expect([await isThere(), (await seeMedia(appa.call, anew)).ok]).toEqual([false, false])
  })
})

it.each(['whoever took it out', 'an admin'])(
  'after a yes from %s, a face comes back only once it is chosen anew',
  async (who) => {
    const { world, arjun, meera, circle } = family
    const post = await herPicture(family)
    const isShown = await DOORS['person.picture_id']?.(await picture())
    await settles()
    must(await takeDown(meera.call, circle, post))
    expect(await isShown?.()).toBe(false)
    const { id } = await onlyDown(arjun.call, post)
    if (who === 'an admin') {
      const { first } = await twoAdmins(world)
      must(await askAdmins(arjun.call, id))
      must(await decide(first.call, id, 'open'))
    } else must(await letItBack(meera.call, id))
    expect(await isShown?.()).toBe(false)
    const isShownAnew = await DOORS['person.picture_id']?.(await picture())
    await settles()
    expect(await isShownAnew?.()).toBe(true)
  },
)
