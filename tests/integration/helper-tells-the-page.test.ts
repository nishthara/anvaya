import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Output } from '@anvaya/shared'
import { newPerson, relativeIn } from '../support/circles'
import { allowsAi, household, isCalled, talksToHelper } from '../support/helper'
import type { Household } from '../support/helper'
import { letterWorld } from '../support/letters'
import type { LetterWorld } from '../support/letters'
import { must } from '../support/people'
import { createWorld } from '../support/world'

vi.setConfig({ testTimeout: 30_000 })

type Told = Output<'tellHelper'>

let world: LetterWorld
let family: Household
beforeEach(async () => {
  world = await letterWorld()
  family = await household(world)
})

const asPageSees = (reply: unknown) => (reply as Told).for

describe('whom it understood, so that a page can open the right place', () => {
  it.each([
    ['Send a message to Arjun', 'letter'],
    ['I have a question for Arjun', 'question'],
  ])('%s', async (words, kind) => {
    const { arjun, paati, circle } = family
    const reply = await (await talksToHelper(world, paati.call)).says(words)
    expect(asPageSees(reply)).toEqual({
      ...{ kind, personId: arjun.id, name: 'Arjun' },
      ...{ circleId: circle.id, circleName: circle.name },
    })
  })

  it('is nobody while it isn’t sure, and the one she taps when two have that name', async () => {
    const { arjun, paati, circle } = family
    const other = await relativeIn(world, circle, 'Ravi')
    await isCalled(world, other, 'Arjun')
    const talk = await talksToHelper(world, paati.call)
    expect(talk.started).not.toHaveProperty('for')
    expect(await talk.says('Send a message')).not.toHaveProperty('for')
    const asked = await talk.says('Send a message to Arjun')
    expect(asked).not.toHaveProperty('for')
    expect(asked.choices.map(({ personId }) => personId).toSorted()).toEqual([arjun.id, other.id].toSorted())
    const chosen = must(await talk.tell({ kind: 'choice', personId: other.id }))
    expect(asPageSees(chosen)).toMatchObject({ personId: other.id, circleId: circle.id })
  })

  it('is never somebody she has blocked, and the answer is the one that writing to them has', async () => {
    const { arjun, paati } = family
    must(await paati.call('block', { personId: arjun.id }))
    const talk = await talksToHelper(world, paati.call)
    expect(await talk.trySaying('Send a message to Arjun')).toEqual({ ok: false, error: 'you_blocked_them' })
    expect(await talk.trySaying('I have a question for Arjun')).toEqual({ ok: false, error: 'you_blocked_them' })
  })

  it('doesn’t tell her that somebody has blocked her', async () => {
    const { arjun, meera, paati } = family
    must(await arjun.call('block', { personId: paati.id }))
    const talk = await talksToHelper(world, paati.call)
    const [his, hers] = [await talk.says('Send a message to Arjun'), await talk.says('Send a message to Meera')]
    expect(asPageSees(his)).toMatchObject({ personId: arjun.id })
    expect(Object.keys(his).toSorted()).toEqual(Object.keys(hers).toSorted())
    expect(asPageSees(hers)).toMatchObject({ personId: meera.id })
  })

  it('is nobody who has left, and nobody from a family that isn’t hers', async () => {
    const { meera, paati, circle } = family
    await newPerson(world, 'Mallory')
    must(await meera.call('leaveCircle', { circleId: circle.id }))
    const talk = await talksToHelper(world, paati.call)
    for (const name of ['Meera', 'Mallory']) {
      const reply = await talk.says(`Send a message to ${name}`)
      expect(reply).not.toHaveProperty('for')
      expect(reply.says).not.toContain(name)
    }
  })
})

describe('whether only her yes to AI is missing', () => {
  it('is said as long as there is a helper, and nothing more', async () => {
    const { meera, paati } = family
    expect(must(await meera.call('seeHelper', {}))).toEqual({ isThere: false, needsYes: true })
    expect(must(await paati.call('seeHelper', {}))).toEqual({ isThere: true })
    await allowsAi(paati.call, false)
    expect(must(await paati.call('seeHelper', {}))).toEqual({ isThere: false, needsYes: true })
  })

  it('is not said when it is off, whatever they answered', async () => {
    const off = await createWorld({ hasHelper: false })
    const one = await newPerson(off, 'Meera')
    expect(must(await one.call('seeHelper', {}))).toEqual({ isThere: false })
    await allowsAi(one.call)
    expect(must(await one.call('seeHelper', {}))).toEqual({ isThere: false })
  })
})

it('promises to write to somebody, and never that it sends', async () => {
  const talk = await talksToHelper(world, family.paati.call)
  const said = [talk.started, await talk.says('Tell me a joke')].map(({ says }) => says)
  for (const words of said) {
    expect(words).toContain('write to somebody')
    expect(words).not.toMatch(/send/i)
  }
})
