import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { watches } from '../support/calm'
import { leaveCircle, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import { hoursPass } from '../support/events'
import { opens, seeMedia, sends } from '../support/media'
import { createMemory, put } from '../support/memories'
import { keepChildOut } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { sendReply, speaks, under } from '../support/replies'
import { askAdmins, askForItBack, childAtHome, herPicture, letItBack, onlyDown } from '../support/taken-down'
import { openTakenDown, seeTakenDown, takeDown } from '../support/taken-down'
import type { What } from '../support/taken-down'
import { badPicture, decide, NOT_FOUND, onlyCase, report, twoAdmins } from '../support/safety'
import { changePost, deletePost, joins, seePost, writes } from '../support/timelines'

/** SPEC 30.27: whoever took something out opens it once more before they decide, and only then. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

/** Arjun's photo, taken out by Meera as a parent or for running the circle, and asked for back. */
async function askedFor(by: 'a parent' | 'whoever runs the circle' = 'a parent') {
  const { world, arjun, meera, circle } = family
  const post = await herPicture(family)
  if (by === 'a parent') must(await takeDown(meera.call, circle, post))
  else must(await meera.call('takeOutPost', { circleId: circle.id, postId: post.id }))
  const { id } = await onlyDown(arjun.call, post)
  must(await askForItBack(arjun.call, id))
  const [file] = must(await openTakenDown(meera.call, id)).media
  const { url } = must(await seeMedia(meera.call, file?.id ?? ''))
  expect(await world.files.open(url ?? '')).not.toBeNull()
  return { post, id, photo: file?.id ?? '', url: url ?? '' }
}
type AskedFor = Awaited<ReturnType<typeof askedFor>>
/** Also through the link that she had. */
async function isClosed({ id, photo, url }: AskedFor) {
  const { world, meera } = family
  await world.settle()
  expect(await openTakenDown(meera.call, id)).toEqual(NOT_FOUND)
  expect((await seeMedia(meera.call, photo)).ok).toBe(false)
  expect(await world.files.open(url)).toBeNull()
}

const ENDS: Record<string, (asked: AskedFor) => Promise<unknown>> = {
  'whoever took it out lets it back': async ({ id }) => letItBack(family.meera.call, id),
  'an admin lets it back': async ({ id }) => {
    const { first } = await twoAdmins(family.world)
    must(await askAdmins(family.arjun.call, id))
    return decide(first.call, (await onlyCase(first.call)).id, 'open')
  },
  'its author changes it': async ({ post }) => changePost(family.arjun.call, post.id, { text: 'Something else' }),
  'its author deletes it': async ({ post }) => deletePost(family.arjun.call, post.id),
  'whoever took it out blocks its author': async () => family.meera.call('block', { personId: family.arjun.id }),
  'whoever took it out reports it': async ({ post }) => report(family.meera.call, post),
  'whoever took it out leaves the circle': async () => leaveCircle(family.meera.call, family.circle),
}
it.each(Object.entries(ENDS))('it closes when %s', async (_when, ends) => {
  const asked = await askedFor()
  must((await ends(asked)) as Awaited<ReturnType<typeof letItBack>>)
  await isClosed(asked)
})

it('it closes for whoever ran the circle and does not any more', async () => {
  const { arjun, meera, circle } = family
  const asked = await askedFor('whoever runs the circle')
  must(await setRole(arjun.call, circle, meera.id, 'member'))
  await isClosed(asked)
})

it('asked beside something else with the same photo, only what was taken out opens', async () => {
  const { arjun, meera, circle } = family
  const first = await herPicture(family)
  const { text } = must(await seePost(arjun.call, first.id))
  must(await takeDown(meera.call, circle, first))
  const second = await herPicture(family)
  must(await changePost(arjun.call, second.id, { text: 'Look at this one' }))
  await family.world.settle()
  const beside = await onlyDown(arjun.call, second)
  must(await askForItBack(arjun.call, beside.id))
  expect(must(await openTakenDown(meera.call, beside.id)).text).toBe(text)
  expect(await seePost(meera.call, second.id)).toEqual(NOT_FOUND)
})

it('an admin’s no leaves it open to whoever took it out, who can still decide', async () => {
  const { world, arjun, meera } = family
  const { first } = await twoAdmins(world)
  const { id, photo } = await askedFor()
  must(await askAdmins(arjun.call, id))
  must(await decide(first.call, (await onlyCase(first.call)).id, 'closed'))
  must(await openTakenDown(meera.call, id))
  expect(await opens(world, meera.call, photo)).not.toBeNull()
})

it('what was asked for in the words of before stays closed', async () => {
  const { world, meera } = family
  const asked = await askedFor()
  await world.db.query('update taken_down set may_be_opened = false')
  expect(must(await seeTakenDown(meera.call)).items).toMatchObject([{ isAskedFor: true, mayOpen: false }])
  expect(await openTakenDown(meera.call, asked.id)).toEqual(NOT_FOUND)
})

it('their open screens hear that there is something new, and nothing more', async () => {
  const { arjun, meera, circle } = family
  const post = await herPicture(family)
  must(await takeDown(meera.call, circle, post))
  const hears = await watches(meera.call)
  must(await askForItBack(arjun.call, (await onlyDown(arjun.call, post)).id))
  expect(await hears()).toMatchObject({ startAnew: false, gone: [], hasNew: true })
  must(await changePost(arjun.call, post.id, { text: 'Something else' }))
  expect(await hears()).toMatchObject({ startAnew: false, gone: [], hasNew: true })
})

it('a memory opens with its own words and photos, and nothing else that is in it', async () => {
  const { world, arjun, meera, circle } = family
  const photo = await sends(world, arjun.call, badPicture('the rain'), { contentType: 'image/jpeg' })
  const other = await writes(arjun.call, 'Only for me')
  const things = [put('media', photo), put('post', other)]
  const memory = must(
    await createMemory(arjun.call, { title: 'Monsoon', text: 'It rained', circleIds: [circle.id], things }),
  )
  await world.settle()
  const what: What = { kind: 'memory', id: memory.id }
  must(await takeDown(meera.call, circle, what))
  const { id } = await onlyDown(arjun.call, what)
  must(await askForItBack(arjun.call, id))
  const seen = must(await openTakenDown(meera.call, id))
  expect(seen).toMatchObject({ text: 'Monsoon\n\nIt rained', media: [{ id: photo }] })
  expect(seen.media).toHaveLength(1)
  expect(await opens(world, meera.call, photo)).not.toBeNull()
})

it('a reply opens with its recording, for whoever could find it in the circle', async () => {
  const { world, meera, arjun, appa, suresh, circle, cousins, child } = family
  must(await setRole(meera.call, cousins, suresh.id, 'core'))
  await joins(world, cousins, appa)
  await hoursPass(world.db, 1, ['circle_member'])
  const hers = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
  const things = [{ kind: 'post', id: hers }]
  const spring = must(await createMemory(meera.call, { title: 'Spring', circleIds: [cousins.id], things })).id
  const garden = await writes(meera.call, 'The garden', [cousins])
  await world.settle()
  const goes = async (who: Someone, to: ReturnType<typeof under>, text: string) => {
    const said = must(await sendReply(appa.call, cousins, to, { text, recordingId: await speaks(world, appa) }))
    await world.settle()
    must(await who.call('takeOutPost', { circleId: cousins.id, postId: said.id }))
    const { rows } = await world.db.query<{ id: string }>('select id from taken_down where thing_id = $1', [said.id])
    must(await askForItBack(appa.call, rows[0]?.id ?? ''))
    return rows[0]?.id ?? ''
  }
  const here = await goes(suresh, under('post', garden), 'Listen')
  const seen = must(await openTakenDown(suresh.call, here))
  expect(seen).toMatchObject({ text: 'Listen', media: [{ kind: 'voice' }] })
  expect(await opens(world, suresh.call, seen.media[0]?.id ?? '')).not.toBeNull()
  expect(await openTakenDown(arjun.call, here)).toEqual(NOT_FOUND)

  must(await letItBack(suresh.call, here))
  const about = await goes(meera, under('memory', spring), 'How she walks')
  must(await openTakenDown(meera.call, about))
  await world.db.query('update taken_down set by_id = $2, is_for_child = false where id = $1', [about, suresh.id])
  expect(await openTakenDown(suresh.call, about)).toEqual(NOT_FOUND)
})

it.each(['a parent', 'whoever runs the circle'])(
  'a reply sent after %s took out another one is asked for by itself, and they decide without opening it',
  async (by) => {
    const { world, arjun, meera, appa, circle } = family
    const who = by === 'a parent' ? meera : arjun
    const garden = under('post', await writes(arjun.call, 'The garden', [circle]))
    const tree = () => sends(world, appa.call, badPicture('the tree'), { contentType: 'image/jpeg' })
    const says = async (text: string) => {
      const files = { mediaIds: [await tree()], recordingId: await speaks(world, appa) }
      const { id } = must(await sendReply(appa.call, circle, garden, { text, ...files }))
      await world.settle()
      return { what: { kind: 'post', id } as const, files: [...files.mediaIds, files.recordingId] }
    }
    const first = await says('Our tree')
    if (who === meera) must(await takeDown(meera.call, circle, first.what))
    else must(await arjun.call('takeOutPost', { circleId: circle.id, postId: first.what.id }))
    const later = await says('The same tree, and more')
    must(await letItBack(who.call, must(await seeTakenDown(who.call)).items[0]?.id ?? ''))

    const { rows } = await world.db.query<{ id: string }>('select id from taken_down where thing_id = $1', [
      later.what.id,
    ])
    const id = rows[0]?.id ?? ''
    must(await askForItBack(appa.call, id))
    expect(must(await seeTakenDown(who.call)).items).toMatchObject([{ id, isAskedFor: true, mayOpen: false }])
    expect(await openTakenDown(who.call, id)).toEqual(NOT_FOUND)
    for (const file of later.files) expect((await seeMedia(who.call, file)).ok).toBe(false)
    must(await letItBack(who.call, id))
    expect((await seeMedia(who.call, later.files[0] ?? '')).ok).toBe(true)
  },
)

it('what was for a child opens only while the child is allowed there', async () => {
  const { world, arjun, meera, circle, child } = family
  const photo = await sends(world, meera.call, badPicture('the swing'), { contentType: 'image/jpeg' })
  const id = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id, mediaIds: [photo] })
  await world.settle()
  must(await arjun.call('takeOutPost', { circleId: circle.id, postId: id }))
  const down = await onlyDown(meera.call, { kind: 'post', id })
  must(await askForItBack(meera.call, down.id))
  const reads = async () => (await openTakenDown(arjun.call, down.id)).ok
  const before = await reads()
  const link = must(await seeMedia(arjun.call, photo)).url ?? ''
  expect(await world.files.open(link)).not.toBeNull()
  must(await keepChildOut(meera.call, child.id, circle))
  expect([before, await reads()]).toEqual([true, false])
  await world.settle()
  expect(await world.files.open(link)).toBeNull()
})

it('it is closed while a report about it is open', async () => {
  const asked = await askedFor()
  await family.world.db.query("update safety_check set status = 'reported' where thing_id = $1", [asked.post.id])
  expect(await openTakenDown(family.meera.call, asked.id)).toEqual(NOT_FOUND)
})
