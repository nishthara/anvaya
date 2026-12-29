import type { CircleId } from '@anvaya/shared'
import { expect, it } from 'vitest'
import type { DatabasePort } from '../../api/src/integrations/ports'
import { circlesWithNews } from '../../api/src/core/stories'
import { circlesWithNewThings, lastArrivedIn } from '../../api/src/core/timelines'
import { KEPT } from '../../scripts/kept-questions'
import { bothWays } from '../support/both-ways'
import { relativeIn } from '../support/circles'
import { arjunStartsACircle, must } from '../support/people'
import { writeToAll } from '../support/letters'
import { writes } from '../support/timelines'
import type { World } from '../support/world'
import { realDatabase } from './support/database'
import { createOutside } from './support/servers'

const database = realDatabase()
const UNDONE = new Error('So that nothing of it stays')

it('the app’s own login may ask them, and hears what their text answers', async () => {
  const { port } = database()
  const [who] = await port.query<{ name: string }>('select current_user as name')
  expect(who).toEqual({ name: 'anvaya_app' })
  const outside = createOutside(database())
  const server = outside.startServer()
  const { arjun, circle } = await arjunStartsACircle(server)
  const world = { ...server, db: database().pool } as unknown as World
  const meera = await relativeIn(world, circle, 'Meera')
  await writes(arjun, 'The beach', [circle], { happened: { year: 1996, month: 5 } })
  must(await writeToAll(arjun, circle, 'Dear all'))
  await outside.settle()
  expect(await bothWays(port)).toBeGreaterThan(10)

  // Every row that a plan was kept for is another one now.
  await database().pool.query('analyze')
  for (let i = 0; i < 5; i += 1) await writes(meera.call, `Day ${String(i)}`, [circle])
  await outside.settle()
  expect(await bothWays(port)).toBeGreaterThan(30)
  expect(outside.problems).toEqual([])

  // In a change, what it has just written counts already, and nobody else sees that.
  const now = new Date(Date.now() + 60_000)
  const asked = async (on: typeof port) => ({
    arrived: (await lastArrivedIn(on, meera.id, [circle.id], now)).get(circle.id),
    news: [...(await circlesWithNews(on, meera.id))],
    things: await circlesWithNewThings(on, meera.id, now),
  })
  const before = await asked(port)
  expect(before.things).toEqual([circle.id] satisfies CircleId[])
  await expect(
    port.transaction(async (tx) => {
      expect(await asked(tx)).toEqual(before)
      await tx.query('update circle_member set removed_at = now() where person_id = $1', [meera.id])
      expect(await asked(tx)).toMatchObject({ news: [], things: [] })
      expect(await asked(port)).toEqual(before)
      await bothWays(tx)
      throw UNDONE
    }),
  ).rejects.toBe(UNDONE)
  expect(await asked(port)).toEqual(before)
})

it('a connection plans them the first time, and not again', async () => {
  const client = await database().pool.connect()
  const port: DatabasePort = {
    query: async <Row>(sql: string, params: readonly unknown[] = []) =>
      (await client.query(sql, [...params])).rows as Row[],
    transaction: () => Promise.reject(UNDONE),
  }
  const took = async () => {
    const began = performance.now()
    for (const { ask, takes } of KEPT) {
      await ask(
        port,
        takes.map((type) => (type === 'timestamptz' ? new Date() : null)),
      )
    }
    return performance.now() - began
  }
  try {
    const first = await took()
    const later = [await took(), await took(), await took(), await took()]
    // Without anything to find, planning takes ten times as long as asking.
    expect(Math.min(...later)).toBeLessThan(first / 2)
  } finally {
    client.release()
  }
})
