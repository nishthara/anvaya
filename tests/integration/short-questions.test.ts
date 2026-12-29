import { expect, it } from 'vitest'
import { relativeIn } from '../support/circles'
import { appaIn, arjunStartsACircle, ask, must, QUESTION } from '../support/people'
import { seeCircleTimeline, seeTimeline, writes } from '../support/timelines'
import { createWorld } from '../support/world'

/**
 * Postgres takes about 0.2 MB for each `select` it has to plan, on every connection that asks. A small server has room
 * for five connections with these. A rule that stands in one question many times belongs in a function, as in 0300.
 */
const MOST_SELECTS = 220

it('no list asks a question that a small server has no room to plan', async () => {
  const world = await createWorld()
  const { arjun, circle } = await arjunStartsACircle(world)
  const meera = await relativeIn(world, circle, 'Meera')
  await writes(arjun, 'The beach at last', [circle])
  const question = { circleId: circle.id, tellerId: appaIn(circle), question: QUESTION, withoutJoining: true }
  const { thread } = must(await ask(arjun, question))
  for (const call of [arjun, meera.call]) {
    must(await call('seeCircles', {}))
    must(await seeTimeline(call, {}))
    must(await seeCircleTimeline(call, circle, {}))
  }
  must(await arjun('seeThread', { threadId: thread.id }))
  await world.settle()

  const selects = world.queries.map((sql) => sql.match(/\bselect\b/g)?.length ?? 0)
  expect(selects.length).toBeGreaterThan(20)
  expect(Math.max(...selects)).toBeLessThanOrEqual(MOST_SELECTS)
})
