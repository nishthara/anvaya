import { beforeEach, describe, expect, it, vi } from 'vitest'
import { seeProfile } from '../support/circles'
import type { Someone } from '../support/circles'
import { addSide, asks, leaveGathering, says } from '../support/gatherings'
import { sendLetter } from '../support/letters'
import { changeMemory, createMemory, put } from '../support/memories'
import type { Put } from '../support/memories'
import { askParent, becomeParent, stepBack } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { decide, dispute, onlyCase, report, startAdmin, twoAdmins, WAR } from '../support/safety'
import { askAdmins, childAtHome, onlyDown } from '../support/taken-down'
import { deletePost, writes } from '../support/timelines'

/** SPEC 22.9 and 30: whatever a memory holds, no parent decides as an admin about what was made for their child. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

let family: TwoCircles
let first: Someone
beforeEach(async () => {
  family = await childAtHome()
  ;({ first } = await twoAdmins(family.world))
})

const NOT_YOURS = { ok: false, error: 'not_yours_to_decide' }

const makes = {
  'a post': async () =>
    put('post', await writes(family.meera.call, 'Her first steps', [family.circle], { forChildId: family.child.id })),
  'a letter': async () => {
    const letter = { to: 'everyone', text: 'She says hello', forChildId: family.child.id } as const
    return put('letter', must(await sendLetter(family.meera.call, family.circle, letter)).id)
  },
  'a story that somebody was asked for': async () => put('turn', (await toldForHer()).storyId),
  'what somebody added to one': async () => {
    const { threadId } = await toldForHer()
    return put('turn', must(await addSide(family.arjun.call, threadId, 'I was there too.')).id)
  },
  'the same, once it is a story of its own': async () => {
    const { threadId } = await toldForHer()
    const side = must(await addSide(family.arjun.call, threadId, 'I was there too.'))
    must(await leaveGathering(family.meera.call, side.threadId))
    return put('turn', side.id)
  },
} satisfies Record<string, () => Promise<Put>>

/** Meera asks Raman for her child, and everybody at home hears his story. */
async function toldForHer() {
  const { world, meera, appa, circle, child } = family
  const threadId = must(await asks(meera.call, circle, appa, 'Who sang?', { forChildId: child.id })).thread.id
  const { id: storyId } = await says(appa.call, threadId, 'My mother did.')
  must(await meera.call('confirmSpeaker', { turnId: storyId }))
  await world.settle()
  return { threadId, storyId }
}

async function memoryWith(things: Put[], owner = family.meera, title = 'Her year') {
  await family.world.settle()
  const memory = { title, things, circleIds: [family.circle.id] }
  const { id } = must(await createMemory(owner.call, memory))
  await family.world.settle()
  return { kind: 'memory', id } as const
}

/** Suresh isn't in the family's circle. */
async function sureshIsAParentToo() {
  const { meera, suresh, child } = family
  must(await askParent(meera.call, child.id, suresh))
  must(await becomeParent(suresh.call, child.id))
}

async function areAdmins(...people: Someone[]) {
  family.world.change({ admins: people.map(({ id }) => id) })
  for (const { call } of people) must(await startAdmin(call))
}

/** Suresh reads that it isn't his to decide, and the other admin can. */
async function onlyTheOtherDecides() {
  const { suresh } = family
  await areAdmins(first, suresh)
  const { id, mayDecide } = await onlyCase(suresh.call)
  expect(mayDecide).toBe(false)
  expect(await decide(suresh.call, id, 'open')).toEqual(NOT_YOURS)
  expect(await onlyCase(first.call)).toMatchObject({ id, mayDecide: true })
  must(await decide(first.call, id, 'open'))
}

describe('no parent decides as an admin about a memory that holds something made for their child', () => {
  it.each(Object.entries(makes))('such as %s', async (_, make) => {
    const memory = await memoryWith([await make()])
    must(await report(family.appa.call, memory, 'threats'))
    await sureshIsAParentToo()
    await onlyTheOtherDecides()
  })

  it.each(['is taken out of it', 'is deleted'])('also once that %s after the report', async (how) => {
    const { meera, appa } = family
    const thing = await makes['a post']()
    const memory = await memoryWith([thing])
    must(await report(appa.call, memory, 'threats'))
    if (how === 'is deleted') must(await deletePost(meera.call, thing.id))
    else must(await changeMemory(meera.call, memory.id, { title: 'Her year' }))
    await family.world.settle()
    await sureshIsAParentToo()
    await onlyTheOtherDecides()
  })

  it('also when its owner disputes it, and when they are no parent any more', async () => {
    const memory = await memoryWith([await makes['a post']()], family.meera, WAR)
    must(await dispute(family.meera.call, memory))
    await sureshIsAParentToo()
    must(await stepBack(family.suresh.call, family.child.id))
    await onlyTheOtherDecides()
  })

  it.each([
    ['who said yes before it was taken out, also with that out of it', true],
    ['who said yes later', false],
  ])('and when its owner asks the admins to let it back, for a parent %s', async (_, wasBefore) => {
    const { arjun, appa, circle } = family
    const memory = await memoryWith([await makes['a post']()], appa)
    if (wasBefore) await sureshIsAParentToo()
    must(await arjun.call('takeOutMemory', { circleId: circle.id, memoryId: memory.id }))
    if (wasBefore) must(await changeMemory(appa.call, memory.id, { title: 'Her year' }))
    else await sureshIsAParentToo()
    await family.world.settle()
    must(await askAdmins(appa.call, (await onlyDown(appa.call, memory)).id))
    await onlyTheOtherDecides()
  })

  it('nor about what somebody added to a story for their child, once it is a story of its own', async () => {
    const { id } = await makes['the same, once it is a story of its own']()
    must(await report(family.appa.call, { kind: 'turn', id }, 'threats'))
    await sureshIsAParentToo()
    await onlyTheOtherDecides()
  })
})

it('and a memory with nothing for their child in it is theirs to decide about', async () => {
  const { appa, circle, suresh, arjun } = family
  const memory = await memoryWith([put('post', await writes(arjun.call, 'The garden', [circle]))])
  await makes['a post']()
  must(await report(appa.call, memory, 'threats'))
  await sureshIsAParentToo()
  await areAdmins(first, suresh)
  const { id } = await onlyCase(suresh.call)
  must(await decide(suresh.call, id, 'open'))
})

it('when both admins are parents, both still hear that it waits, and it stays as it was', async () => {
  const { world, meera, arjun, appa, suresh } = family
  const memory = await memoryWith([await makes['a post']()], appa)
  await sureshIsAParentToo()
  await areAdmins(meera, suresh)
  const sent = world.email.sent.length
  must(await report(arjun.call, memory, 'threats'))
  await world.settle()
  expect(world.email.sent).toHaveLength(sent + 2)
  for (const { call } of [meera, suresh]) {
    const { id, ...one } = await onlyCase(call)
    expect(one).toMatchObject({ mayDecide: false, decision: 'waiting', othersCanSee: true })
    expect(await decide(call, id, 'closed')).toEqual(NOT_YOURS)
    // This one says only what waits for them.
    expect(must(await seeProfile(call))).not.toHaveProperty('somethingWaits')
  }
})
