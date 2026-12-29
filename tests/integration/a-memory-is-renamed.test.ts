import { beforeEach, expect, it, vi } from 'vitest'
import { AiFailed, STILL_LISTENING } from '../../api/src/integrations/ports'
import { calmFamily, minutesUntil, WAIT, waitIsOver } from '../support/calm'
import { leaveCircle, removeMember, setRole } from '../support/circles'
import { asks, gatheredFamily, says } from '../support/gatherings'
import { daysPass } from '../support/housekeeping'
import { jpeg } from '../support/made/jpeg'
import { wav } from '../support/made/wav'
import { opens, sends } from '../support/media'
import { changeMemory, createMemory, put, putsIn, renameMemory, seeMemory, shareMemory } from '../support/memories'
import { must } from '../support/people'
import { BAD, holdBack, NOT_FOUND, safeFamily } from '../support/safety'
import type { SafeFamily } from '../support/safety'
import { send } from '../support/circles'
import { writes } from '../support/timelines'

/** SPEC 15.5. `renameMemory` gives a memory another title, under every rule that `changeMemory` has for one. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

const INVALID = { ok: false, error: 'invalid_request' }
let family: SafeFamily
beforeEach(async () => {
  family = await safeFamily()
})

/** Arjun's, with words, a day, a picture and a post in it, and shared with the circle. */
async function summer() {
  const { world, arjun, circle } = family
  const picture = await sends(world, arjun.call, jpeg(), { contentType: 'image/jpeg' })
  const things = [put('media', picture), put('post', await writes(arjun.call, 'The beach', [circle]))]
  const words = { title: 'Summer', text: 'We were small.', happened: { year: 1996, month: 5 } }
  const memory = must(await createMemory(arjun.call, { ...words, things, circleIds: [circle.id] }))
  await world.settle()
  return { picture, things, memory: must(await seeMemory(arjun.call, memory.id)) }
}

it('only the title is another one, and everything else stays', async () => {
  const { world, arjun, meera } = family
  const { memory, picture, things } = await summer()
  const renamed = must(await renameMemory(arjun.call, memory.id, '  The long summer \n'))
  const { changedAt } = renamed
  expect(renamed).toEqual({ ...memory, title: 'The long summer', changed: true, changedAt })
  expect(Date.parse(changedAt ?? '')).toBeGreaterThan(Date.parse(memory.changedAt ?? ''))
  expect(must(await seeMemory(arjun.call, memory.id))).toEqual(renamed)
  const hers = must(await seeMemory(meera.call, memory.id))
  expect(hers).toMatchObject({ title: 'The long summer', text: 'We were small.', changed: true, changedAt: null })
  expect(putsIn(hers)).toEqual(things)
  expect(await opens(world, meera.call, picture)).not.toBeNull()
  expect(world.problems).toEqual([])
})

it('the same title again changes nothing, and is looked at by nobody', async () => {
  const { world, arjun } = family
  const { memory } = await summer()
  const asked = world.safety.asked.length
  expect(must(await renameMemory(arjun.call, memory.id, ' Summer '))).toEqual(memory)
  await world.settle()
  expect(must(await seeMemory(arjun.call, memory.id))).toEqual(memory)
  expect(world.safety.asked).toHaveLength(asked)
})

it('needs a title that a memory can have, and nothing else is taken', async () => {
  const { arjun } = family
  const { memory } = await summer()
  for (const title of ['', '  ', 'x'.repeat(201), 'Sum\0mer', null]) {
    expect(await send(arjun.call, 'renameMemory', { memoryId: memory.id, title })).toEqual(INVALID)
  }
  expect(await send(arjun.call, 'renameMemory', { memoryId: memory.id })).toEqual(INVALID)
  // Whatever else is sent along is no part of it.
  await send(arjun.call, 'renameMemory', { memoryId: memory.id, title: 'Summer', text: null, things: [] })
  expect(must(await seeMemory(arjun.call, memory.id))).toEqual(memory)
})

it('is only for its owner, also not for whoever runs the circle', async () => {
  const { world, arjun, meera, circle } = family
  must(await setRole(arjun.call, circle, meera.id, 'core'))
  const { memory } = await summer()
  expect(await renameMemory(meera.call, memory.id, 'Hers')).toEqual(NOT_FOUND)
  expect(await renameMemory(arjun.call, crypto.randomUUID(), 'Mine')).toEqual(NOT_FOUND)
  expect(await renameMemory(world.browser(), memory.id, 'Mine')).toEqual({ ok: false, error: 'sign_in_required' })
  expect(must(await seeMemory(arjun.call, memory.id))).toEqual(memory)
})

it.each(['left by herself', 'was taken out'])(
  'once Meera %s, she can’t say anything more there with it',
  async (how) => {
    const { world, arjun, meera, circle } = family
    const { id } = must(await createMemory(meera.call, { title: 'Pongal', circleIds: [circle.id] }))
    await world.settle()
    must(await (how === 'was taken out' ? removeMember(arjun.call, circle, meera.id) : leaveCircle(meera.call, circle)))
    for (const title of ['You will be sorry', 'Pongal']) {
      expect(await renameMemory(meera.call, id, title)).toEqual({ ok: false, error: 'left_circle' })
    }
    expect(must(await seeMemory(arjun.call, id)).title).toBe('Pongal')
  },
)

it('a new title is looked at before anybody else reads it', async () => {
  const { world, arjun, meera } = family
  const { memory } = await summer()
  const goOn = holdBack(family)
  must(await renameMemory(arjun.call, memory.id, 'The garden'))
  expect(await seeMemory(meera.call, memory.id)).toEqual(NOT_FOUND)
  goOn()
  await world.settle()
  await world.tick()
  expect(must(await seeMemory(meera.call, memory.id)).title).toBe('The garden')
})

it('one that the check stops is read by nobody else, and a good one brings the memory back', async () => {
  const { world, arjun, meera } = family
  const { memory } = await summer()
  expect(must(await renameMemory(arjun.call, memory.id, `Summer ${BAD}`))).toHaveProperty('check')
  await world.settle()
  expect(await seeMemory(meera.call, memory.id)).toEqual(NOT_FOUND)
  must(await renameMemory(arjun.call, memory.id, 'Summer'))
  await world.settle()
  expect(must(await seeMemory(meera.call, memory.id)).title).toBe('Summer')
})

it('what nobody could look at is tried again when its owner sends the same title', async () => {
  const { world, arjun, meera, circle } = family
  const { listen } = world.safety
  world.safety.listen = () => Promise.reject(new AiFailed(STILL_LISTENING, { charged: true, next: 'retry' }))
  const voice = await sends(world, arjun.call, wav(5), { kind: 'voice', contentType: 'audio/wav' })
  const { id } = must(
    await createMemory(arjun.call, { title: 'Songs', things: [put('media', voice)], circleIds: [circle.id] }),
  )
  await daysPass(world, 2)
  await world.tick()
  const held = must(await seeMemory(arjun.call, id))
  expect(held).toMatchObject({ check: { status: 'held', about: null } })
  expect(await seeMemory(meera.call, id)).toEqual(NOT_FOUND)
  world.safety.listen = listen
  await world.db.query('update safety_look set listening = null')
  expect(must(await renameMemory(arjun.call, id, 'Songs')).changedAt).toBe(held.changedAt)
  await world.settle()
  expect(must(await seeMemory(meera.call, id)).title).toBe('Songs')
})

it('while it waits to open, another title begins the wait anew, and the same one doesn’t', async () => {
  const calm = await calmFamily()
  const { world, arjun, meera, circle } = calm
  const { id } = must(await createMemory(arjun.call, { title: 'Summer' }))
  must(await shareMemory(arjun.call, id, circle))
  await world.settle()
  await world.db.query(`update memory_circle set shared_at = shared_at - interval '5 minutes'`)
  const left = async () => minutesUntil(must(await seeMemory(arjun.call, id)).waits?.[0]?.opensAt)
  must(await renameMemory(arjun.call, id, 'Summer'))
  expect(await left()).toBeLessThan(WAIT - 4)
  must(await renameMemory(arjun.call, id, 'The long summer'))
  expect(await left()).toBeGreaterThan(WAIT - 1)
  expect(await seeMemory(meera.call, id)).toEqual(NOT_FOUND)
  await waitIsOver(world)
  expect(must(await seeMemory(meera.call, id)).title).toBe('The long summer')
})

it('the page that was open before has to look again, and `changeMemory` works as it did', async () => {
  const { arjun } = family
  const { memory, things } = await summer()
  const renamed = must(await renameMemory(arjun.call, memory.id, 'The long summer'))
  const old = { title: 'Summer', things: things.slice(1), changedAt: memory.changedAt }
  expect(await changeMemory(arjun.call, memory.id, old)).toEqual({ ok: false, error: 'look_again' })
  expect(must(await seeMemory(arjun.call, memory.id))).toEqual(renamed)
  const changed = must(await changeMemory(arjun.call, memory.id, { ...old, changedAt: renamed.changedAt }))
  expect(changed).toMatchObject({ title: 'Summer', text: null, happened: null })
  expect(putsIn(changed)).toEqual(things.slice(1))
})

it('what its owner can’t open just now stays in it, and no answer says so', async () => {
  const { arjun, meera, paati, circle } = await gatheredFamily()
  must(await setRole(arjun.call, circle, meera.id, 'core'))
  const { thread } = must(await asks(meera.call, circle, paati, 'Which bus?'))
  const { id: turnId } = await says(paati.call, thread.id, 'The number 12.')
  must(await meera.call('confirmSpeaker', { turnId }))
  const { id } = must(await createMemory(arjun.call, { title: 'Rain', things: [put('turn', turnId)] }))
  must(await send<object>(meera.call, 'takeOutStory', { circleId: circle.id, turnId }))
  const renamed = must(await renameMemory(arjun.call, id, 'The rain'))
  expect(renamed).toMatchObject({ things: [], someForOthers: false, threadId: null })
  must(await send<object>(meera.call, 'showStoryAgain', { circleId: circle.id, turnId }))
  expect(putsIn(must(await seeMemory(arjun.call, id)))).toEqual([put('turn', turnId)])
})
