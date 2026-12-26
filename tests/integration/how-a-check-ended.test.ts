import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { calmFamily, NOTHING, waitIsOver, watches } from '../support/calm'
import type { CalmFamily } from '../support/calm'
import type { Someone } from '../support/circles'
import { minutesPass } from '../support/letter-drafts'
import { must } from '../support/people'
import {
  decide,
  dispute,
  disputedPost,
  holdBack,
  mark,
  NOT_FOUND,
  onlyCase,
  picturePost,
  postOf,
  report,
  takeBackReport,
  takeOrder,
  twoAdmins,
} from '../support/safety'
import { changePost, seePost, sharePost, writes } from '../support/timelines'

/** SPEC 23.7: what the open screens of an author hear, who sees their own thing before and after. */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 })
const DOUBT = mark('violence', 0.5)
const TOLD = { startAnew: false, gone: [], hasNew: true }

let family: CalmFamily
let admin: Someone
let hears: Awaited<ReturnType<typeof watches>>
beforeEach(async () => {
  family = await calmFamily()
  ;({ first: admin } = await twoAdmins(family.world))
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const label = async (id: string) =>
  (must(await seePost(family.arjun.call, id)) as { check?: { status: string } }).check?.status ?? null

describe('an author hears', () => {
  it.each(['open', 'closed'] as const)('that an admin has answered: %s', async (decision) => {
    const id = await disputedPost(family)
    hears = await watches(family.arjun.call)
    must(await decide(admin.call, (await onlyCase(admin.call)).id, decision))
    expect(await label(id)).toBe(decision === 'open' ? null : 'held')
    expect(await hears()).toMatchObject(TOLD)
  })

  it.each([
    ['fine', 'Mangoes', null],
    ['closed', `Appa in the war ${DOUBT}`, 'held'],
  ])('that a look which took longer than the answer has ended: %s', async (_, text, ends) => {
    const { world, arjun, circle } = family
    const release = holdBack(family)
    const id = await writes(arjun.call, text, [circle])
    expect(await label(id)).toBe('checking')
    hears = await watches(arjun.call)
    release()
    await world.settle()
    expect(await label(id)).toBe(ends)
    expect(await hears()).toMatchObject(TOLD)
  })

  it('that a doubt from before the second look has opened after all', async () => {
    const { world, arjun, circle } = family
    const release = holdBack(family)
    const id = await writes(arjun.call, `Appa in the war ${DOUBT}`, [circle])
    release()
    await world.settle()
    hears = await watches(arjun.call)
    world.change({ hasSecondLook: true })
    await world.tick()
    await world.settle()
    expect(await label(id)).toBeNull()
    expect(await hears()).toMatchObject(TOLD)
  })

  it('once that it has to wait longer, and then how it ended', async () => {
    const { world, arjun, circle } = family
    const release = holdBack(family)
    const id = await writes(arjun.call, 'Mangoes', [circle])
    hears = await watches(arjun.call)
    world.safety.broken.add('look')
    release()
    await world.settle()
    expect(await label(id)).toBe('waiting')
    expect(await hears()).toMatchObject(TOLD)
    await minutesPass(world, 6)
    await world.tick()
    expect(await hears()).toMatchObject(NOTHING)
    world.safety.broken.delete('look')
    await minutesPass(world, 60)
    await world.tick()
    expect(await label(id)).toBeNull()
    expect(await hears()).toMatchObject(TOLD)
  })

  it('alone, while it still waits for others', async () => {
    const { world, arjun, meera, circle } = family
    const id = await writes(arjun.call, 'Mangoes')
    const release = holdBack(family)
    must(await sharePost(arjun.call, id, circle))
    hears = await watches(arjun.call)
    const others = await watches(meera.call)
    release()
    await world.settle()
    expect(await label(id)).toBeNull()
    expect(await hears()).toMatchObject(TOLD)
    expect(await others()).toMatchObject(NOTHING)
    await waitIsOver(world)
    expect(await others()).toMatchObject(TOLD)
  })
})

describe('an author hears nothing', () => {
  it('of what the answer to sharing said already', async () => {
    const { world, arjun, circle } = family
    hears = await watches(arjun.call)
    const id = await writes(arjun.call, 'Mangoes', [circle])
    await world.settle()
    expect(await label(id)).toBeNull()
    expect(await hears()).toMatchObject(NOTHING)
  })

  const closing: Record<string, () => Promise<{ id: string; reports: [Someone, string][] }>> = {
    'two people': async () => {
      const { arjun, meera, appa, circle } = family
      const id = await writes(arjun.call, 'Mangoes', [circle])
      return { id, reports: [meera, appa].map((one) => [one, 'threats']) }
    },
    'one, about a child': async () => {
      const { arjun, meera, circle } = family
      return { id: await writes(arjun.call, 'Mangoes', [circle]), reports: [[meera, 'child_sexual']] }
    },
    'one, about words that a look then keeps closed': async () => {
      const { arjun, meera, circle } = family
      const id = await writes(arjun.call, `Mangoes ${mark('intimate', 0.1)}`, [circle])
      return { id, reports: [[meera, 'intimate']] }
    },
    'one, about a picture': async () => {
      const { postId: id } = await picturePost(family, 'sea', family.arjun)
      return { id, reports: [[family.meera, 'intimate']] }
    },
  }
  it.each(Object.keys(closing))('when reports close it, nor when they are taken back: %s', async (who) => {
    const { world, arjun } = family
    const { id, reports } = (await closing[who]?.()) ?? { id: '', reports: [] }
    await world.settle()
    expect(await label(id)).toBeNull()
    hears = await watches(arjun.call)
    const made: [Someone, string][] = []
    for (const [by, category] of reports) {
      made.push([by, must(await report(by.call, postOf(id), category as never)).id])
      await world.settle()
      await world.tick()
    }
    expect(await label(id)).toBe('held')
    expect(await hears()).toMatchObject(NOTHING)
    for (const [by, reportId] of made) must(await takeBackReport(by.call, reportId))
    await world.settle()
    await world.tick()
    expect(await hears()).toMatchObject(NOTHING)
  })

  it('when words that were reported are looked at and come back', async () => {
    const { world, arjun, meera, circle } = family
    const id = await writes(arjun.call, 'We sold the house', [circle])
    await world.settle()
    world.change({ hasSecondLook: true })
    hears = await watches(arjun.call)
    must(await report(meera.call, postOf(id), 'intimate'))
    await world.settle()
    expect(await label(id)).toBeNull()
    expect(await hears()).toMatchObject(NOTHING)
  })

  it('when reports are taken back that it had disputed', async () => {
    const { world, arjun, meera, appa, circle } = family
    const id = await writes(arjun.call, 'Mangoes', [circle])
    await world.settle()
    const first = must(await report(meera.call, postOf(id)))
    must(await report(appa.call, postOf(id)))
    must(await dispute(arjun.call, postOf(id)))
    hears = await watches(arjun.call)
    must(await takeBackReport(meera.call, first.id))
    await world.settle()
    expect(await label(id)).toBeNull()
    expect(await hears()).toMatchObject(NOTHING)
  })

  it('at the moment of an order', async () => {
    const { world, arjun, meera, circle } = family
    const id = await writes(arjun.call, 'Mangoes', [circle])
    await world.settle()
    hears = await watches(arjun.call)
    must(await takeOrder(admin.call, postOf(id)))
    await world.settle()
    expect(await seePost(meera.call, id)).toEqual(NOT_FOUND)
    expect(await hears()).toMatchObject(NOTHING)
  })
})

it('an author hears that a changed one is fine again, though somebody reported it before', async () => {
  const { world, arjun, meera, circle } = family
  const id = await writes(arjun.call, 'Mangoes', [circle])
  await world.settle()
  must(await report(meera.call, postOf(id)))
  const release = holdBack(family)
  must(await changePost(arjun.call, id, { text: 'More mangoes' }))
  hears = await watches(arjun.call)
  release()
  await world.settle()
  expect(await label(id)).toBeNull()
  // Else silence would tell them of the report.
  expect(await hears()).toMatchObject(TOLD)
})
