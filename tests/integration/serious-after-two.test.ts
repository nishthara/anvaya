import { expect, it } from 'vitest'
import { relativeIn } from '../support/circles'
import { must } from '../support/people'
import { admin, casesOf, postOf, report, safeFamily } from '../support/safety'
import { writes } from '../support/timelines'

it('an admin hears that something is intimate, also when two people had closed it already for less', async () => {
  const family = await safeFamily()
  const { world, circle, arjun, meera } = family
  const appa = await relativeIn(world, circle, 'Raghavan')
  const lakshmi = await admin(world)
  const post = await writes(arjun.call, 'What the aunt told', [circle])
  await world.settle()
  must(await report(meera.call, postOf(post), 'threats'))
  must(await report(appa.call, postOf(post), 'threats'))
  await world.settle()
  expect(await casesOf(lakshmi.call)).toEqual([])
  must(await report(meera.call, postOf(post), 'intimate'))
  await world.settle()
  expect(await casesOf(lakshmi.call)).toMatchObject([{ why: 'reported', about: 'intimate' }])
})
