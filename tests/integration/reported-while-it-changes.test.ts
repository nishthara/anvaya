import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Someone } from '../support/circles'
import { changeMemory, createMemory, seeMemory, shareMemory } from '../support/memories'
import { allowChild } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { BAD, casesOf, holdBack, NOT_FOUND, report, seeReports, takeBackReport, twoAdmins } from '../support/safety'
import type { SafetyThing } from '@anvaya/shared'
import { childAtHome, takeDown } from '../support/taken-down'
import { changePost, seePost, sharePost, writes } from '../support/timelines'

/** SPEC 21.17: what reached somebody can be reported, also in the moment in which its author changes it. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})

interface Kind {
  /** Arjun's, and there for everybody in the circle. */
  shares: (text: string) => Promise<SafetyThing>
  says: (id: string, text: string) => Promise<unknown>
  sees: (one: Someone, id: string) => Promise<{ ok: boolean }>
}
const KINDS: Record<string, Kind> = {
  post: {
    shares: async (text) => ({ kind: 'post', id: await writes(family.arjun.call, text, [family.circle]) }),
    says: (id, text) => changePost(family.arjun.call, id, { text }),
    sees: ({ call }, id) => seePost(call, id),
  },
  memory: {
    shares: async (title) => {
      const memory = { title, text: null, happened: null, circleIds: [family.circle.id], things: [] }
      return { kind: 'memory', id: must(await createMemory(family.arjun.call, memory)).id }
    },
    says: (id, title) => changeMemory(family.arjun.call, id, { title }),
    sees: ({ call }, id) => seeMemory(call, id),
  },
}

describe.each(Object.entries(KINDS))('a %s', (_kind, { shares, says, sees }) => {
  it('that is looked at again, because it was changed, can still be reported by whoever had it', async () => {
    const { world, meera, appa } = family
    const what = await shares('The house')
    await world.settle()
    const goOn = holdBack(family)
    await says(what.id, 'The garden')
    expect(await sees(meera, what.id)).toEqual(NOT_FOUND)
    must(await report(meera.call, what, 'child_sexual'))
    expect(must(await seeReports(meera.call)).items.map((one) => one.what)).toEqual([what])
    goOn()
    await world.settle()
    await world.tick()
    for (const one of [meera, appa]) expect(await sees(one, what.id)).toEqual(NOT_FOUND)
    const { first } = await twoAdmins(world)
    expect(await casesOf(first.call)).toHaveLength(1)
  })

  it('that is looked at again can still be taken down by a parent', async () => {
    const { world, meera, appa, circle } = family
    const what = (await shares('The house')) as Parameters<typeof takeDown>[2]
    await world.settle()
    const goOn = holdBack(family)
    await says(what.id, 'The garden')
    must(await takeDown(meera.call, circle, what))
    goOn()
    await world.settle()
    await world.tick()
    expect(await sees(appa, what.id)).toEqual(NOT_FOUND)
  })

  it('that was reported while it was looked at stays so once they take that back', async () => {
    const { world, meera, appa } = family
    const what = await shares('The house')
    await world.settle()
    const goOn = holdBack(family)
    await says(what.id, `The garden ${BAD}`)
    for (const { call } of [meera, appa]) must(await report(call, what))
    for (const { call } of [meera, appa]) {
      const [mine] = must(await seeReports(call)).items
      must(await takeBackReport(call, mine?.id ?? ''))
      expect(await sees(meera, what.id)).toEqual(NOT_FOUND)
    }
    goOn()
    await world.settle()
    await world.tick()
    for (const one of [meera, appa]) expect(await sees(one, what.id)).toEqual(NOT_FOUND)
  })

  it('that comes to another circle while it is looked at was never there', async () => {
    const { world, arjun, suresh, meera, cousins, child } = family
    must(await allowChild(meera.call, child.id, cousins))
    const what = (await shares('The house')) as Parameters<typeof takeDown>[2]
    await world.settle()
    const goOn = holdBack(family)
    await says(what.id, 'The garden')
    must(await (what.kind === 'post' ? sharePost : shareMemory)(arjun.call, what.id, cousins))
    await world.db.query(`update ${what.kind}_circle set shared_at = now() where circle_id = $1`, [cousins.id])
    expect(await report(suresh.call, what)).toEqual(NOT_FOUND)
    expect(await takeDown(meera.call, cousins, what)).toEqual(NOT_FOUND)
    goOn()
    await world.settle()
    await world.tick()
    must(await report(suresh.call, what))
  })

  it('that nobody else has had yet, or that is held, is still no thing that anybody hears of', async () => {
    const { world, meera, circle } = family
    const goOn = holdBack(family)
    const fresh = (await shares('The house')) as Parameters<typeof takeDown>[2]
    expect(await report(meera.call, fresh)).toEqual(NOT_FOUND)
    expect(await takeDown(meera.call, circle, fresh)).toEqual(NOT_FOUND)
    goOn()
    await world.settle()
    await world.tick()
    await says(fresh.id, `The garden ${BAD}`)
    await world.settle()
    expect(await report(meera.call, fresh)).toEqual(NOT_FOUND)
    expect(await takeDown(meera.call, circle, fresh)).toEqual(NOT_FOUND)
  })
})
