import { expect, it, vi } from 'vitest'
import { PASSWORD } from '../support/circles'
import { createMemory } from '../support/memories'
import { must } from '../support/people'
import { replies, under } from '../support/replies'
import { casesOf, report, twoAdmins } from '../support/safety'
import { childAtHome } from '../support/taken-down'
import { writes } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000 })

/** SPEC 31.13: it is for what stands in the memory above, and not for what whoever replied could see there. */
it('a parent doesn’t decide about a reply under a memory with something for the child in it, whoever wrote it', async () => {
  const { world, arjun, meera, suresh, circle, cousins, child } = await childAtHome()
  const { second } = await twoAdmins(world)
  const hers = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
  await world.settle()
  for (const [things, words] of [
    [[{ kind: 'post', id: hers }], 'Just you wait'],
    [[], 'Wait for tonight'],
  ] as const) {
    const { id } = must(await createMemory(meera.call, { title: words, circleIds: [cousins.id], things: [...things] }))
    await world.settle()
    const threat = await replies(world, suresh, cousins, under('memory', id), words)
    must(await report(arjun.call, { kind: 'post', id: threat }, 'threats'))
  }
  world.change({ admins: [meera.id, second.id] })
  must(await meera.call('startAdmin', { proof: { password: PASSWORD } }))
  expect((await casesOf(meera.call)).map(({ mayDecide }) => mayDecide).toSorted()).toEqual([false, true])
  expect((await casesOf(second.call)).map(({ mayDecide }) => mayDecide)).toEqual([true, true])
  expect(world.problems).toEqual([])
})
