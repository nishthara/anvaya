import { expect, it, vi } from 'vitest'
import { realDatabase, transaction } from './support/database'
import { empties, tellsWhenSlow } from './support/slow'

const database = realDatabase({ empty: true })

it('a test that stands still says at which step, and which question of whom waits for which other', async () => {
  const { pool, heldUp } = database()
  await pool.query('create table one (id int); insert into one values (1)')
  const said: string[] = []
  let waits: Promise<unknown> = Promise.resolve()
  await transaction(pool, async (tx) => {
    await tx.query('select 1 from one for update')
    waits = pool.query('delete from one')
    await heldUp(1)
    const watch = tellsWhenSlow(database(), 300, (text) => said.push(text))
    watch.begins('step 1', 'the family')
    watch.begins('step 2', 'the other')
    await vi.waitFor(
      () => {
        expect(said).toHaveLength(1)
      },
      { timeout: 5000 },
    )
  })
  await waits
  expect(said[0]).toMatch(/^This is slow\. Now: step 2, the other, for \d+ ms$/m)
  expect(said[0]).toMatch(/^The database: \d+ active Lock .*delete from one held up by \d+$/m)
})

it('so does emptying the tables before a test, also when somebody forgot a transaction there', async () => {
  const { pool, heldUp } = database()
  await pool.query('create table two (id int); insert into two values (1)')
  const said: string[] = []
  let isEmpty: Promise<void> = Promise.resolve()
  await transaction(pool, async (tx) => {
    await tx.query('select 1 from two for update')
    isEmpty = empties(database(), 'two', 300, (text) => said.push(text))
    await heldUp(1)
    await vi.waitFor(
      () => {
        expect(said).toHaveLength(1)
      },
      { timeout: 5000 },
    )
  })
  await isEmpty
  expect(said[0]).toMatch(/^This is slow\. Now: before the test, emptying the tables, for \d+ ms$/m)
  expect(said[0]).toMatch(/^The database: \d+ idle in transaction .*select 1 from two for update$/m)
  expect(said[0]).toMatch(/^The database: \d+ active Lock .*truncate two cascade held up by \d+$/m)
  expect((await pool.query('select 1 from two')).rows).toEqual([])
})

it('and one that ends in time says nothing', async () => {
  const said: string[] = []
  const watch = tellsWhenSlow(database(), 30, (text) => said.push(text))
  watch.begins('step 1', 'the family')
  watch.ends()
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(said).toEqual([])
})
