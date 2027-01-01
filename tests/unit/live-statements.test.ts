import { expect, it } from 'vitest'
import { createTally, nameOf } from '../../scripts/live-statements.js'

it('gives a statement the same name here and as Postgres keeps it, and never its words', () => {
  const ours = `\n  select 'post' as kind, coalesce(n, -1), true from post\n where id = $1 and made > now() - interval '1 day' limit 20;`
  const kept = `select $2 as kind, coalesce(n, $3), $4 from post where id = $1 and made > now() - interval $5 limit $6`
  expect(nameOf(ours)).toMatch(/^[0-9a-f]{10}$/)
  expect(nameOf(ours)).toBe(nameOf(kept))
  expect(nameOf(ours)).not.toBe(nameOf(ours.replace('made', 'born')))
  // Postgres takes this word for a value too.
  expect(nameOf('select extract(epoch from made) from post')).toBe(nameOf('select extract($1 from made) from post'))
  // A number in a name belongs to it.
  expect(nameOf('select timeline_6($1)')).not.toBe(nameOf('select timeline_7($1)'))
  expect(nameOf(`select 'Paati''s letter'`)).toBe(nameOf('select $1'))
})

it('says what is being asked now, for how long, and how long its transaction is open', () => {
  let now = 0
  const tally = createTally(() => now)
  const [one, other] = [{}, {}]
  tally.begin(one, 'begin')(0)
  now = 2000
  tally.begin(one, 'select id from post')
  tally.begin(other, 'select id from turn')
  now = 5000
  expect(tally.now()).toEqual([
    { name: nameOf('select id from post'), length: 19, seconds: 3, open: 5 },
    { name: nameOf('select id from turn'), length: 19, seconds: 3, open: null },
  ])
})

it('forgets a transaction that has ended, also when that went wrong', () => {
  let now = 0
  const tally = createTally(() => now)
  const one = {}
  for (const end of ['commit', 'rollback']) {
    tally.begin(one, 'begin')(0)
    tally.begin(one, end)()
    now += 1000
    const done = tally.begin(one, 'select id from post')
    expect(tally.now()).toMatchObject([{ open: null }])
    done(1)
  }
  expect(tally.now()).toEqual([])
})

it('tells those that took longest in all, and those with the longest answer', () => {
  let now = 0
  const tally = createTally(() => now)
  const took = (text: string, ms: number, rows?: number) => {
    const done = tally.begin({}, text)
    now += ms
    done(rows)
  }
  for (let i = 0; i < 20; i += 1) for (let n = 0; n < 9; n += 1) took(`select ${'a'.repeat(i + 1)}`, 1000, 2)
  took('select rare', 5000)
  took('select nothing_much', 1, 1)
  const told = tally.most()
  expect(told.length).toBeLessThanOrEqual(20)
  expect(told[0]).toEqual({ name: nameOf('select a'), length: 8, times: 9, seconds: 9, longest: 1, rows: 18 })
  expect(told.map(({ name }) => name)).toContain(nameOf('select rare'))
  expect(told.map(({ name }) => name)).not.toContain(nameOf('select nothing_much'))
})
