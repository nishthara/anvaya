import { beforeEach, expect, it, vi } from 'vitest'
import type { Someone } from '../support/circles'
import { must } from '../support/people'
import {
  decide,
  disputedPost,
  onlyCase,
  postOf,
  report,
  safeFamily,
  seeCase,
  takeOrder,
  twoAdmins,
} from '../support/safety'
import type { SafeFamily } from '../support/safety'
import { seesIn, writes } from '../support/timelines'

/** SPEC 25: a decision names what the admin saw, and what the other one has decided is a part of that. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
const LOOK_AGAIN = { ok: false, error: 'look_again' }
let family: SafeFamily
let admins: { first: Someone; second: Someone }
beforeEach(async () => {
  family = await safeFamily()
  admins = await twoAdmins(family.world)
})
async function reportedPost(): Promise<string> {
  const post = await writes(family.arjun.call, 'Look at this', [family.circle])
  await family.world.settle()
  must(await report(family.meera.call, postOf(post), 'child_sexual'))
  await family.world.settle()
  return post
}
const appaSees = () => seesIn(family.appa.call, family.circle)
const KINDS = [
  ['a case about a child', reportedPost],
  ['a post that its author disputes', () => disputedPost(family)],
] as const

it.each(KINDS)('%s: the second admin sees a no first, and can still say yes', async (_what, begins) => {
  await begins()
  const { first, second } = admins
  const { id } = await onlyCase(first.call)
  must(await seeCase(second.call, id))
  must(await decide(first.call, id, 'closed'))
  expect(await decide(second.call, id, 'open')).toEqual(LOOK_AGAIN)
  await family.world.settle()
  expect(await appaSees()).toEqual([])
  expect(must(await seeCase(second.call, id))).toMatchObject({ decision: 'closed' })
  must(await decide(second.call, id, 'open'))
  await family.world.settle()
  expect(await appaSees()).toHaveLength(1)
})

it.each(KINDS)('%s: the second admin sees a yes first, and can still say no', async (_what, begins) => {
  await begins()
  const { first, second } = admins
  const { id } = await onlyCase(first.call)
  must(await seeCase(second.call, id))
  must(await decide(first.call, id, 'open'))
  expect(await decide(second.call, id, 'closed')).toEqual(LOOK_AGAIN)
  await family.world.settle()
  expect(await appaSees()).toHaveLength(1)
  expect(must(await seeCase(second.call, id))).toMatchObject({ decision: 'open' })
  must(await decide(second.call, id, 'closed'))
  await family.world.settle()
  expect(await appaSees()).toEqual([])
})

it('the second admin sees an order first', async () => {
  const post = await disputedPost(family)
  const { first, second } = admins
  const { id } = await onlyCase(first.call)
  must(await seeCase(second.call, id))
  expect(must(await takeOrder(first.call, postOf(post)))).toMatchObject({ id })
  expect(await decide(second.call, id, 'open')).toEqual(LOOK_AGAIN)
  expect(must(await seeCase(second.call, id))).toMatchObject({ why: 'order', decision: 'closed' })
})
