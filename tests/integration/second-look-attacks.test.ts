import type { PersonId } from '@anvaya/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { send } from '../support/circles'
import { asks, handOver } from '../support/gatherings'
import { must } from '../support/people'
import { casesOf, CHILD, decide, dispute, mark, postOf, report, takeBackReport } from '../support/safety'
import { jpeg } from '../support/made/jpeg'
import { sends } from '../support/media'
import { TEXTS } from '../support/safety-rules'
import { stage } from '../support/safety-walk'
import type { Stage } from '../support/safety-walk'
import { changePost, seePost, writes } from '../support/timelines'

/** Attacks on the second look together with the admins. Found by walking, and made as short as they get. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

const UNUSABLE = 'link_unusable'
let on: Stage
beforeEach(async () => {
  on = await stage(true)
})
const settles = async () => {
  await on.world.settle()
  await on.world.tick()
  await on.world.settle()
}
const othersSee = async (id: string) => (await seePost(on.kavya.call, id)).ok
function gate() {
  let open = (): void => undefined
  const isOpen = new Promise<void>((resolve) => (open = resolve))
  return {
    isOpen,
    open: () => {
      open()
    },
  }
}
const childCases = async () => (await casesOf(on.lakshmi.call)).filter(({ why }) => why === 'child')

describe('SPEC 23.6: what the judge suspects to be about a child waits for an admin', () => {
  it('also once whoever reported its picture takes that back', async () => {
    const mediaId = await sends(on.world, on.arjun.call, jpeg(), { contentType: 'image/jpeg' })
    const id = await writes(on.arjun.call, TEXTS.forChild, [on.circle], { mediaIds: [mediaId] })
    await settles()
    const { id: reportId } = must(await report(on.meera.call, postOf(id), 'intimate'))
    await settles()
    expect(await childCases()).toMatchObject([{ decision: 'waiting' }])
    must(await takeBackReport(on.meera.call, reportId))
    await settles()
    expect(await childCases()).toMatchObject([{ decision: 'waiting' }])
    expect(await othersSee(id)).toBe(false)
  })

  it('also once the two who reported its words take that back, after its author disputed it', async () => {
    const id = await writes(on.arjun.call, TEXTS.forChild, [on.circle])
    await settles()
    const first = must(await report(on.meera.call, postOf(id), 'threats'))
    const second = must(await report(on.appa.call, postOf(id), 'threats'))
    must(await dispute(on.arjun.call, postOf(id)))
    await settles()
    expect(await childCases()).toMatchObject([{ decision: 'waiting' }])
    must(await takeBackReport(on.meera.call, first.id))
    must(await takeBackReport(on.appa.call, second.id))
    await settles()
    expect(await othersSee(id)).toBe(false)
  })
})

it('SPEC 23.6: a report that is taken back while the judge looks opens nothing that it then suspects', async () => {
  const { world, arjun, meera, circle } = on
  const mediaId = await sends(world, arjun.call, jpeg(), { contentType: 'image/jpeg' })
  const id = await writes(arjun.call, TEXTS.forChild, [circle], { mediaIds: [mediaId] })
  await settles()
  const { judge } = world.safety
  const held = gate()
  const begun = gate()
  world.safety.judge = async (...asked) => {
    begun.open()
    await held.isOpen
    return judge(...asked)
  }
  const { id: reportId } = must(await report(meera.call, postOf(id), 'intimate'))
  await begun.isOpen
  must(await takeBackReport(meera.call, reportId))
  expect(await othersSee(id)).toBe(true)
  held.open()
  await settles()
  expect(await childCases()).toMatchObject([{ decision: 'waiting' }])
  expect(await othersSee(id)).toBe(false)
  expect(must(await seePost(arjun.call, id))).toMatchObject({ check: { status: 'held', about: null } })
})

it.each([
  ['open', ['judge', 'challenge'], true],
  ['closed', [], false],
] as const)(
  'while a child case waits, nobody pays for a second look at other words. Then: %s',
  async (says, passes, opens) => {
    const { world, arjun, circle, lakshmi } = on
    const id = await writes(arjun.call, `At the river ${CHILD}`, [circle])
    await settles()
    world.safety.asked = []
    must(await changePost(arjun.call, id, { text: `Appa in the war ${mark('violence', 0.5)}` }))
    const began = async () =>
      (await world.db.query('select status, began_at from safety_check where post_id = $1', [id])).rows
    await settles()
    const first = await began()
    for (let minute = 0; minute < 3; minute += 1) await settles()
    // Nor does it begin anew every minute, and take the turn of others.
    expect(await began()).toEqual(first)
    const dearer = () => world.safety.asked.map(({ pass }) => pass).filter((pass) => pass !== 'look')
    expect(dearer()).toEqual([])
    const [waits] = await childCases()
    must(await decide(lakshmi.call, waits?.id ?? '', says))
    await settles()
    const after = await began()
    for (let minute = 0; minute < 3; minute += 1) await settles()
    expect(await began()).toEqual(after)
    expect(dearer()).toEqual(passes)
    expect(await othersSee(id)).toBe(opens)
  },
)

describe('a private link that is made anew (held)', () => {
  let paati: PersonId
  beforeEach(async () => {
    const about = { circleId: on.circle.id, name: 'Kamala', callName: 'Paati', language: 'ta-IN' }
    paati = must(await send<{ id: PersonId }>(on.arjun.call, 'addMember', about)).id
  })
  const greeting = async (linkUrl: string) => {
    const seen = await on.world.browser(linkUrl)('seeQuestion', {})
    return seen.ok ? seen.data.tellerName : seen.error
  }
  /** First asked of Appa, because only whoever was asked instead gets another link. */
  const asksInstead = async (text: string) => {
    const { thread } = must(await asks(on.arjun.call, on.circle, on.appa, text))
    await settles()
    const handsOver = async () => {
      const asked = must(await handOver(on.arjun.call, thread.id, { id: paati }, true))
      await settles()
      return asked
    }
    const first = await handsOver()
    const what = { kind: 'turn', id: first.thread.turns[0]?.id ?? '' } as const
    return { what, again: async () => greeting((await handsOver()).linkUrl) }
  }
  const calls = async (callName: string) => {
    must(await send(on.arjun.call, 'changeRelationship', { circleId: on.circle.id, personId: paati, callName }))
    await settles()
  }

  it.each(['open', 'closed'] as const)('waits for the admin after a dispute, who says %s', async (says) => {
    const { again, what } = await asksInstead('Appa in the war [[violence:0.5]] [[judge:hold]]')
    expect(await again()).toBe(UNUSABLE)
    must(await dispute(on.arjun.call, what))
    await settles()
    await calls('Amma')
    expect(await again()).toBe(UNUSABLE)
    const [found] = await casesOf(on.lakshmi.call)
    must(await decide(on.lakshmi.call, found?.id ?? '', says))
    await settles()
    expect(await again()).toBe(says === 'open' ? 'Amma' : UNUSABLE)
    await calls('Paati [[violence:0.97]]')
    expect(await again()).toBe(UNUSABLE)
    await calls('Paati')
    expect(await again()).toBe(says === 'open' ? 'Paati' : UNUSABLE)
  })

  it('opens when both dearer models say that it is fine, and no name undoes what one held', async () => {
    const fine = await asksInstead('Appa in the war [[violence:0.5]]')
    expect(await fine.again()).toBe('Paati')
    const held = await asksInstead(`${TEXTS.forChild} [[violence:0.5]]`)
    expect(await held.again()).toBe(UNUSABLE)
    await calls('Amma')
    expect(await held.again()).toBe(UNUSABLE)
    expect(await fine.again()).toBe('Amma')
  })
})
