import { beforeEach, expect, it, vi } from 'vitest'
import { must } from '../support/people'
import { casesOf, CHILD, decide, dispute, postOf, report, seeCase } from '../support/safety'
import { TEXTS } from '../support/safety-rules'
import { stage } from '../support/safety-walk'
import type { Stage } from '../support/safety-walk'
import { changePost, seePost, writes } from '../support/timelines'

/** What somebody found by reading the second look once more. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
const HELD_BY_THE_JUDGE = 'We sold the house [[judge:hold]]'
let on: Stage
beforeEach(async () => {
  on = await stage(true)
})
const settles = async () => {
  await on.world.settle()
  await on.world.tick()
  await on.world.settle()
}
const shares = async (text: string) => {
  const id = await writes(on.arjun.call, text, [on.circle])
  await settles()
  return id
}
const othersSee = async (id: string) => (await seePost(on.kavya.call, id)).ok
const judged = () => on.world.safety.asked.filter(({ pass }) => pass === 'judge')

it('SPEC 21.17: what the models say of reported words closes nobody else who says the same', async () => {
  const reported = await shares(HELD_BY_THE_JUDGE)
  must(await report(on.meera.call, postOf(reported), 'intimate'))
  await settles()
  expect(await othersSee(reported)).toBe(false)
  expect(await othersSee(await shares(HELD_BY_THE_JUDGE))).toBe(true)
  // Nor is the first look at them paid again.
  expect(
    on.world.safety.asked.filter(({ pass, content }) => pass === 'look' && content === HELD_BY_THE_JUDGE),
  ).toHaveLength(1)
})

it('SPEC 23.5: words reported as intimate wait for an admin when no other model may see them', async () => {
  const id = await shares('By the river')
  must(await report(on.meera.call, postOf(id), 'child_sexual'))
  await settles()
  const [first] = await casesOf(on.lakshmi.call)
  must(await seeCase(on.lakshmi.call, first?.id ?? ''))
  must(await decide(on.lakshmi.call, first?.id ?? '', 'open'))
  await settles()
  must(await changePost(on.arjun.call, id, { text: HELD_BY_THE_JUDGE }))
  await settles()
  expect(await othersSee(id)).toBe(true)
  must(await report(on.appa.call, postOf(id), 'intimate'))
  await settles()
  expect(await othersSee(id)).toBe(false)
  expect(judged()).toEqual([])
  expect(await casesOf(on.lakshmi.call)).toMatchObject([{ why: 'reported', about: 'intimate' }])
})

it('a case never shows the reasons for what it said before', async () => {
  const id = await shares(TEXTS.doubted)
  const { rows } = await on.world.db.query<{ reasons: string[] }>(
    'select reasons from safety_check where thing_id = $1',
    [id],
  )
  expect(rows[0]?.reasons).not.toEqual([])
  must(await changePost(on.arjun.call, id, { text: `At the river ${CHILD}` }))
  await settles()
  expect(await casesOf(on.lakshmi.call)).toMatchObject([{ why: 'child', reasons: [] }])
})

it('nor does the case after a no about a child', async () => {
  const id = await shares(`${TEXTS.doubted} [[judge:child]]`)
  const [first] = await casesOf(on.lakshmi.call)
  expect(first).toMatchObject({ why: 'child', reasons: ['cannot_tell'] })
  must(await seeCase(on.lakshmi.call, first?.id ?? ''))
  must(await decide(on.lakshmi.call, first?.id ?? '', 'closed'))
  must(await changePost(on.arjun.call, id, { text: 'By the river' }))
  await settles()
  must(await dispute(on.arjun.call, postOf(id)))
  expect(await casesOf(on.lakshmi.call)).toMatchObject([{ why: 'child', reasons: [] }])
})

it('whoever waits for a look comes before the reasons for an admin', async () => {
  const { world, arjun, circle } = on
  const disputed = await shares('We sold the house')
  for (const { call } of [on.meera, on.appa]) must(await report(call, postOf(disputed), 'threats'))
  for (const pass of ['look', 'judge'] as const) world.safety.broken.add(pass)
  must(await dispute(arjun.call, postOf(disputed)))
  const waits = await writes(arjun.call, 'The mangoes came', [circle])
  await world.settle()
  world.safety.broken.clear()
  await world.db.query('update safety_check set next_try_at = now() where thing_id = $1', [waits])
  await world.db.query('update admin_case set next_look_at = now()')
  const order: string[] = []
  const { look, judge } = world.safety
  world.safety.look = (part) => (order.push('look'), look(part))
  world.safety.judge = (...asked) => (order.push('judge'), judge(...asked))
  await world.tick()
  expect(await othersSee(waits)).toBe(true)
  expect(order).toEqual(['look', 'judge'])
})
