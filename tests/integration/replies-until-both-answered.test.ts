import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { minutesUntil } from '../support/calm'
import { hoursPass } from '../support/events'
import { sendLetter } from '../support/letters'
import { askParent, becomeParent, letsAllSee } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { sendReply, under } from '../support/replies'
import { dispute, onlyCase, openAgain, postOf, shutDown, twoAdmins, WAR } from '../support/safety'
import { childAtHome } from '../support/taken-down'
import { writes } from '../support/timelines'

/** SPEC 31.35, while a second parent has yet to answer for a circle that was closed for now when they became one. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
let to: ReturnType<typeof under>
beforeEach(async () => {
  family = await childAtHome()
  const { world, arjun, meera, circle, child } = family
  await hoursPass(world.db, 1, ['circle_member'])
  await letsAllSee(meera.call, child.id)
  const { first, second } = await twoAdmins(world)
  const letter = { to: 'everyone' as const, text: 'Her first steps', forChildId: child.id }
  to = under('letter', must(await sendLetter(meera.call, circle, letter)).id)
  const war = await writes(arjun.call, WAR, [circle])
  await world.settle()
  await world.tick()
  must(await dispute(arjun.call, postOf(war)))
  const { id } = await onlyCase(first.call)
  must(await askParent(meera.call, child.id, arjun))
  must(await shutDown(first.call, id, 'circle', 'now'))
  must(await becomeParent(arjun.call, child.id))
  must(await openAgain(second.call, id, 'circle'))
  await world.settle()
  world.change({ shareWaitMinutes: 10 })
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
it('a parent’s reply waits', async () => {
  for (const { call } of [family.meera, family.arjun]) {
    const { opensAt } = must(await sendReply(call, family.circle, to, { text: 'How she walks' }))
    expect(minutesUntil(opensAt)).toBeCloseTo(10, 0)
  }
})
