import type { AdminCase } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { seeLetter, sendLetter } from '../support/letters'
import { sends } from '../support/media'
import { changeMemory, createMemory, put, seeMemory, shareMemory } from '../support/memories'
import { allowChild } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture, casesOf, decide, NOT_FOUND, seeCase, twoAdmins } from '../support/safety'
import { askAdmins, childAtHome, herPicture, letItBack, onlyDown, seeTakenDown, takeDown } from '../support/taken-down'
import { changePost, seesIn, sharePost, writes } from '../support/timelines'

/** SPEC 30.14 to 30.16: what a parent took down doesn't come back to the same people by another way. */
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

it('the same picture doesn’t come back in a letter to everybody there', async () => {
  const { arjun, meera, appa, circle } = family
  must(await takeDown(meera.call, circle, await herPicture(family)))
  const letter = { to: 'everyone' as const, text: 'Look', mediaIds: [await picture()], sendAs: 'now' }
  const sent = await sendLetter(arjun.call, circle, letter)
  await settles()
  const opened = sent.ok ? await seeLetter(appa.call, sent.data.id) : null
  expect(opened?.ok ?? false).toBe(false)
})

it('the same picture doesn’t come back in a memory, nor in a post inside one', async () => {
  const { arjun, meera, appa, circle } = family
  must(await takeDown(meera.call, circle, await herPicture(family)))
  const hidden = await writes(arjun.call, 'Not shared', [], { mediaIds: [await picture()] })
  const about = { text: null, happened: null, circleIds: [circle.id] }
  const direct = await createMemory(arjun.call, { ...about, title: 'One', things: [put('media', await picture())] })
  const inside = must(await createMemory(arjun.call, { ...about, title: 'Two', things: [put('post', hidden)] }))
  await settles()
  if (direct.ok) expect((await seeMemory(appa.call, direct.data.id)).ok).toBe(false)
  const seen = await seeMemory(appa.call, inside.id)
  expect(seen.ok ? seen.data.things : []).toEqual([])
})

it('a yes to one circle opens nothing in another', async () => {
  const { arjun, meera, appa, suresh, circle, cousins, child } = family
  must(await allowChild(meera.call, child.id, cousins))
  const post = await herPicture(family)
  const there = await writes(arjun.call, 'There', [cousins], { mediaIds: [await picture()] })
  await settles()
  must(await takeDown(meera.call, circle, post))
  must(await takeDown(meera.call, cousins, { kind: 'post', id: there }))
  const { items } = must(await seeTakenDown(meera.call))
  must(await letItBack(meera.call, items.find(({ circleId }) => circleId === circle.id)?.id ?? ''))
  await settles()
  expect(await seesIn(suresh.call, cousins)).toEqual([])
  expect(await seesIn(appa.call, circle)).toEqual([])
})

it('an admin’s yes to harmless words brings the old ones back to nobody', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { first } = await twoAdmins(world)
  const id = await writes(arjun.call, 'Where she goes to school', [circle])
  await settles()
  const post = { kind: 'post' as const, id }
  must(await takeDown(meera.call, circle, post))
  must(await changePost(arjun.call, id, { text: 'It rains' }))
  await settles()
  // An admin only ever says yes to what was taken down.
  const asked = await askAdmins(arjun.call, (await onlyDown(arjun.call, post)).id)
  expect(asked).toEqual({ ok: false, error: 'look_again' })
  expect(await casesOf(first.call)).toEqual([])
  must(await changePost(arjun.call, id, { text: 'Where she goes to school' }))
  await settles()
  await sharePost(arjun.call, id, circle)
  await settles()
  expect(await seesIn(appa.call, circle)).not.toContain('Where she goes to school')
})

it('an admin’s yes to a harmless picture brings the old one back to nobody', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { first } = await twoAdmins(world)
  const about = { title: 'Our summer', text: null, happened: null }
  const things = async (seen: string) => [put('media', await picture(seen))]
  const { id } = must(
    await createMemory(arjun.call, { ...about, things: await things('the garden'), circleIds: [circle.id] }),
  )
  await settles()
  const memory = { kind: 'memory' as const, id }
  must(await takeDown(meera.call, circle, memory))
  must(await changeMemory(arjun.call, id, { ...about, things: await things('the rain') }))
  await settles()
  // An admin only ever says yes to what was taken down.
  const asked = await askAdmins(arjun.call, (await onlyDown(arjun.call, memory)).id)
  expect(asked).toEqual({ ok: false, error: 'look_again' })
  expect(await casesOf(first.call)).toEqual([])
  must(await changeMemory(arjun.call, id, { ...about, things: await things('the garden') }))
  await settles()
  await shareMemory(arjun.call, id, circle)
  await settles()
  expect((await seeMemory(appa.call, id)).ok).toBe(false)
})

it('the question ends by itself when its author changes it, says so, and can be asked anew as it was', async () => {
  const { world, arjun, meera, appa, circle } = family
  const { first } = await twoAdmins(world)
  const id = await writes(arjun.call, 'Where she goes to school', [circle])
  await settles()
  const post = { kind: 'post' as const, id }
  must(await takeDown(meera.call, circle, post))
  const line = await onlyDown(arjun.call, post)
  must(await askAdmins(arjun.call, line.id))
  const [{ id: caseId, version }] = (await casesOf(first.call)) as [AdminCase]
  must(await changePost(arjun.call, id, { text: 'It rains' }))
  expect(await onlyDown(arjun.call, post)).toMatchObject({ mayReturn: false, admins: 'ended' })
  expect(await casesOf(first.call)).toEqual([])
  for (const decision of ['open', 'closed'] as const) {
    const said = { caseId, decision, version }
    expect(await first.call('decideCase', said as never)).toEqual(NOT_FOUND)
  }
  expect(await askAdmins(arjun.call, line.id)).toEqual({ ok: false, error: 'look_again' })
  must(await changePost(arjun.call, id, { text: 'Where she goes to school' }))
  must(await askAdmins(arjun.call, line.id))
  // Asked anew, it is a new question, and whoever has only seen the first one has to look again.
  expect(await decide(first.call, caseId, 'open')).toEqual({ ok: false, error: 'look_again' })
  must(await seeCase(first.call, caseId))
  must(await decide(first.call, caseId, 'open'))
  must(await sharePost(arjun.call, id, circle))
  expect(await seesIn(appa.call, circle)).toEqual(['Where she goes to school'])
})

it.each([
  ['closed', 'open'],
  ['open', 'closed'],
] as const)(
  'of two admins at the same moment the first counts, and the second hears of it: %s, then %s',
  async (one, other) => {
    const { world, arjun, meera, circle } = family
    const { first, second } = await twoAdmins(world)
    const post = await herPicture(family)
    must(await takeDown(meera.call, circle, post))
    must(await askAdmins(arjun.call, (await onlyDown(arjun.call, post)).id))
    const [asked] = await casesOf(first.call)
    const says = (decision: string) => ({ caseId: asked?.id, version: asked?.version, decision }) as never
    must(await first.call('decideCase', says(one)))
    expect(await second.call('decideCase', says(other))).toEqual({ ok: false, error: 'look_again' })
    expect((await onlyDown(arjun.call, post)).mayReturn).toBe(one === 'open')
    // Having read the first answer, they can still say otherwise.
    must(await decide(second.call, asked?.id ?? '', other))
    expect((await onlyDown(arjun.call, post)).mayReturn).toBe(other === 'open')
  },
)
