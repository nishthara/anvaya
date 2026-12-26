import { beforeEach, expect, it, vi } from 'vitest'
import { leaveCircle, membersOf, setRole, updateProfile } from '../support/circles'
import { removeLetter, seeLetter, sendLetter } from '../support/letters'
import { seeMedia, sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture, block, casesOf, decide, NOT_FOUND, twoAdmins, unblock } from '../support/safety'
import { askAdmins, askForItBack, childAtHome, herPicture } from '../support/taken-down'
import { letItBack, onlyDown, seeTakenDown, takeDown } from '../support/taken-down'
import { changePost, seesIn, sharePost, writes } from '../support/timelines'

/** SPEC 30.14 to 30.19, once more: other ways back, what stays behind, and what one can do to another with it. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
const picture = (seen = 'the garden') =>
  sends(family.world, family.arjun.call, badPicture(seen), { contentType: 'image/jpeg' })
const settles = async () => {
  await family.world.settle()
  await family.world.tick()
  await family.world.settle()
}
const letterToAll = async () => {
  const letter = { to: 'everyone' as const, text: 'Look', mediaIds: [await picture()], sendAs: 'now' as const }
  const { id } = must(await sendLetter(family.arjun.call, family.circle, letter))
  await settles()
  return id
}

it('the same picture doesn’t come back as the face of whoever posted it', async () => {
  const { arjun, meera, appa, circle } = family
  must(await takeDown(meera.call, circle, await herPicture(family)))
  const pictureId = await picture()
  await updateProfile(arjun.call, { name: 'Arjun', language: 'en-IN', city: null, timeZone: null, pictureId })
  await settles()
  const face = (await membersOf(appa.call, circle)).find(({ id }) => id === arjun.id)?.pictureId ?? null
  expect([face, (await seeMedia(appa.call, pictureId)).ok]).toEqual([null, false])
})

it('a letter that nobody has any more after a yes is deleted, with its files', async () => {
  const { world, arjun, meera, circle } = family
  const post = await herPicture(family)
  const letter = await letterToAll()
  must(await removeLetter(arjun.call, letter))
  must(await takeDown(meera.call, circle, post))
  const [line] = must(await seeTakenDown(meera.call)).items
  must(await letItBack(meera.call, line?.id ?? ''))
  await settles()
  const { rows } = await world.db.query('select count(*)::int as left from letter where id = $1', [letter])
  expect(rows).toEqual([{ left: 0 }])
})

it('nobody can do anything with a letter that went, nor learn that it is still there', async () => {
  const { meera, appa, circle } = family
  const post = await herPicture(family)
  const letter = await letterToAll()
  must(await takeDown(meera.call, circle, post))
  expect(await seeLetter(appa.call, letter)).toEqual(NOT_FOUND)
  expect(await removeLetter(appa.call, letter)).toEqual(NOT_FOUND)
})

it('leaving and coming back changes nothing for either of them', async () => {
  const { world, meera, appa, arjun, circle } = family
  const post = await herPicture(family)
  const letter = await letterToAll()
  must(await takeDown(meera.call, circle, post))
  must(await setRole(arjun.call, circle, appa.id, 'core'))
  for (const { id, call } of [arjun, meera]) {
    must(await leaveCircle(call, circle))
    await settles()
    await world.db.query('update circle_member set removed_at = null where circle_id = $1 and person_id = $2', [
      circle.id,
      id,
    ])
  }
  expect((await sharePost(arjun.call, post.id, circle)).ok).toBe(false)
  expect((await seeLetter(appa.call, letter)).ok).toBe(false)
  expect(await seesIn(appa.call, circle)).toEqual([])
})

it('whoever asks learns nothing of being blocked, and isn’t heard until they are unblocked', async () => {
  const { meera, arjun, circle } = family
  const post = await herPicture(family)
  must(await takeDown(meera.call, circle, post))
  must(await block(meera.call, arjun))
  const { id } = await onlyDown(arjun.call, post)
  must(await askForItBack(arjun.call, id))
  expect(await onlyDown(arjun.call, post)).toMatchObject({ hasAsked: true, mayReturn: false, admins: 'not_asked' })
  const isAsked = async () => must(await seeTakenDown(meera.call)).items.map(({ isAskedFor }) => isAskedFor)
  expect(await isAsked()).toEqual([false])
  must(await unblock(meera.call, arjun))
  expect(await isAsked()).toEqual([true])
})

it('an author can’t keep the admins busy with what they can neither see nor close', async () => {
  const { world, arjun, meera, circle } = family
  const { first } = await twoAdmins(world)
  const id = await writes(arjun.call, 'Where she goes to school', [circle])
  await settles()
  must(await takeDown(meera.call, circle, { kind: 'post', id }))
  must(await askAdmins(arjun.call, (await onlyDown(arjun.call, { kind: 'post', id })).id))
  must(await changePost(arjun.call, id, { text: 'It rains' }))
  await settles()
  for (const waiting of await casesOf(first.call)) await decide(first.call, waiting.id, 'closed')
  expect(await casesOf(first.call)).toEqual([])
})
