import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PASSWORD, send, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeCircle, closePlainly, seeClosedCircles, seeClosure } from '../support/closing'
import { asks } from '../support/gatherings'
import { seeLetter, writeTo, writeToAll } from '../support/letters'
import { twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { writes } from '../support/timelines'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })
const HIDDEN = { ok: false, error: 'not_found' }
const NOT_EMPTY = { ok: false, error: 'circle_not_empty' }

let family: TwoCircles
beforeEach(async () => {
  family = await twoCircles()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const closes = ({ call }: Someone = family.arjun, circle = family.circle) =>
  closeCircle(call, circle, circle.name, { password: PASSWORD })
const seesIt = async ({ call }: Someone) => (await call('seeCircle', { circleId: family.circle.id })).ok

describe('what it needs', () => {
  it('is a plain yes while nobody has put anything in it, whoever is there', async () => {
    const { arjun, circle } = family
    expect(must(await seeClosure(arjun.call, circle))).toEqual({ needs: 'yes', keptForDays: 30 })
    must(await closePlainly(arjun.call, circle))
    expect(await seesIt(arjun)).toBe(false)
  })

  it.each([
    ['a post', () => writes(family.meera.call, 'Hello', [family.circle])],
    ['a question', async () => must(await asks(family.arjun.call, family.circle, family.appa, 'Who sang?'))],
    ['a letter to all', async () => must(await writeToAll(family.meera.call, family.circle, 'To all'))],
    ['their own letter', async () => must(await writeTo(family.arjun.call, family.circle, family.appa, 'To you'))],
  ])('is the name and a proof with %s in it', async (_what, make) => {
    const { world, arjun, circle } = family
    await make()
    await world.settle()
    expect(must(await seeClosure(arjun.call, circle)).needs).toBe('name_and_proof')
    expect(await closePlainly(arjun.call, circle)).toEqual(NOT_EMPTY)
    expect(await seesIt(arjun)).toBe(true)
    for (const half of [{ name: circle.name }, { proof: { password: PASSWORD } }]) {
      const tried = await send(arjun.call, 'closeCircle', { circleId: circle.id, ...half })
      expect(tried).toEqual({ ok: false, error: 'invalid_request' })
    }
    must(await closes())
  })

  it('answers the same with and without a letter between two others, and that letter comes back too', async () => {
    const { world, arjun, meera, appa, circle } = family
    const without = must(await seeClosure(arjun.call, circle))
    const { id } = must(await writeTo(meera.call, circle, appa, 'Only between us'))
    await world.settle()
    expect(must(await seeClosure(arjun.call, circle))).toEqual(without)
    expect(must(await seeClosure(meera.call, circle)).needs).toBe('name_and_proof')

    const empty = must(await startAlone(arjun.call, 'Neighbours'))
    const answers = [await closePlainly(arjun.call, empty), await closePlainly(arjun.call, circle)]
    expect(answers[0]).toMatchObject({ ok: true })
    expect(answers[1]).toEqual(answers[0])
    const days = must(await seeClosedCircles(arjun.call)).items.map(({ goneForGoodAt }) => goneForGoodAt?.slice(0, 10))
    expect(days[1]).toBe(days[0])
    must(await bringBack(arjun.call, circle))
    expect(must(await seeLetter(appa.call, id)).text).toBe('Only between us')
  })

  it('is only for those who run it to know', async () => {
    const { appa, suresh, circle } = family
    for (const { call } of [appa, suresh]) {
      expect(await seeClosure(call, circle)).toEqual(HIDDEN)
      expect(await closePlainly(call, circle)).toEqual(HIDDEN)
    }
  })
})
