import { expect, it, vi } from 'vitest'
import { createMemory } from '../support/memories'
import { allowChild, bothParents, letsAllSee } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, replies, under } from '../support/replies'
import { childAtHome } from '../support/taken-down'
import { writes } from '../support/timelines'

vi.setConfig({ testTimeout: 90_000 })

/** SPEC 31.14: whether somebody can see the child is for both parents, and for each circle by itself. */
it('only a circle that both parents said yes to shows the child to those who are in it', async () => {
  const family = await childAtHome()
  const { world, arjun, meera, suresh, circle, cousins, child } = family
  must(await allowChild(meera.call, child.id, cousins))
  await letsAllSee(meera.call, child.id)
  const hers = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
  await world.settle()
  const about = { title: 'Spring', circleIds: [cousins.id], things: [{ kind: 'post', id: hers }] }
  const spring = under('memory', must(await createMemory(meera.call, about)).id)
  await world.settle()
  await replies(world, meera, cousins, spring, 'How she walks')
  expect(await readsUnder(suresh, cousins, spring)).toEqual(['How she walks'])

  await bothParents(family, [circle])
  expect(await readsUnder(suresh, cousins, spring)).toEqual([])
  must(await allowChild(arjun.call, child.id, cousins))
  await letsAllSee(arjun.call, child.id)
  expect(await readsUnder(suresh, cousins, spring)).toEqual(['How she walks'])
  expect(world.problems).toEqual([])
})
