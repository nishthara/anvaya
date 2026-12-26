import type { Circle } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { letsIn, NOT_FOUND, withAChild } from '../support/children'
import type { Household } from '../support/children'
import { relativeIn, removeMember, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { goingTo, has, letterWorld, sendLetter } from '../support/letters'
import type { LetterWorld } from '../support/letters'
import { createMemory, seeMemory } from '../support/memories'
import { must } from '../support/people'
import { changePost, createPost, joins, seePost } from '../support/timelines'

/** Whoever was taken out stays a parent, and may still change what they posted for their child. Who reads that? */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let world: LetterWorld
let family: Household
let cousins: Circle
let kavya: Someone
beforeEach(async () => {
  world = await letterWorld()
  family = await withAChild(world)
  cousins = must(await startAlone(family.meera.call, 'Cousins'))
  kavya = await relativeIn(world, cousins, 'Kavya')
  await letsIn(family.meera.call, family.child.id, cousins)
})
const takesOut = async () => must(await removeMember(family.arjun.call, family.circle, family.meera.id))
const post = async (circles: Circle[], more: object = { forChildId: family.child.id }) =>
  must(await createPost(family.meera.call, { text: 'Before', circleIds: circles.map(({ id }) => id), ...more })).id

it('a post that also stands in another circle changes there, and never comes back to the first', async () => {
  const { arjun, meera, circle } = family
  const id = await post([circle, cousins])
  await takesOut()
  must(await changePost(meera.call, id, { text: 'After' }))
  await world.settle()
  expect(must(await seePost(kavya.call, id))).toMatchObject({ text: 'After', forChild: { name: 'Kuttima' } })
  must(await changePost(meera.call, id, { text: 'For nobody', forChildId: null }))
  await world.settle()
  expect(await seePost(arjun.call, id)).toEqual(NOT_FOUND)
  await joins(world, circle, meera)
  expect(await seePost(arjun.call, id)).toEqual(NOT_FOUND)
})

const WHOSE: Record<string, { more: () => object; answers: object }> = {
  // It has left the circle with her, so she changes what only she has.
  'for her child': { more: () => ({ forChildId: family.child.id }), answers: { ok: true } },
  'for no child': { more: () => ({}), answers: { ok: false, error: 'left_circle' } },
}
it.each(Object.keys(WHOSE))('no new words reach the circle through a memory that is still there: %s', async (whose) => {
  const { arjun, meera, circle } = family
  const id = await post([circle], WHOSE[whose]?.more())
  const about = { title: 'Our summer', things: [{ kind: 'post', id }], circleIds: [circle.id] }
  const memory = must(await createMemory(meera.call, about))
  await world.settle()
  await takesOut()
  for (const more of [{}, { forChildId: null }])
    expect(await changePost(meera.call, id, { text: 'New words', ...more })).toMatchObject(WHOSE[whose]?.answers ?? {})
  await world.settle()
  const seen = must(await seeMemory(arjun.call, memory.id))
  expect(seen.title).toBe('Our summer')
  expect(JSON.stringify([seen, await seePost(arjun.call, id)])).not.toContain('New words')
})

it('a letter for her child that is still on its way never lands, and one that has landed names nobody', async () => {
  const { arjun, meera, circle, child } = family
  const to = { personId: arjun.id }
  const landed = must(await sendLetter(meera.call, circle, { to, text: 'Here', forChildId: child.id }))
  const coming = must(
    await sendLetter(meera.call, circle, {
      to,
      text: 'Later',
      sendAs: { at: world.clock.in({ days: 3 }) },
      forChildId: child.id,
    }),
  )
  await takesOut()
  await world.settle()
  expect(await has(arjun.call)).toEqual({ letters: ['Here'], coming: 0 })
  expect(await goingTo(meera.call, coming.id)).toEqual({ Arjun: 'not_delivered' })
  const seen = must(await arjun.call('seeLetter', { letterId: landed.id }))
  expect(JSON.stringify(seen)).not.toContain('Kuttima')
})
