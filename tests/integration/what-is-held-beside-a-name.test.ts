import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NAME, namedFamily } from '../support/named-family'
import { BAD, lookAt, mark, onlyCase } from '../support/safety'
import { must } from '../support/people'

/** SPEC 22.5: what a look holds beside a name that others read all the same is asked about, and not the name. */
vi.setConfig({ testTimeout: 60_000 })
let all: Awaited<ReturnType<typeof namedFamily>>
beforeEach(async () => {
  all = await namedFamily()
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})

const HELD = [
  ['violent', BAD],
  ['intimate', mark('intimate', 0.97)],
] as const
const ANSWERS = ['open', 'closed'] as const

describe.each(HELD)('a picture that may be %s', (_, seen) => {
  describe.each(['first', 'later'])('the %s one', (which) => {
    it.each(ANSWERS)('is asked about by itself, and the answer is: %s', async (answer) => {
      const before = which === 'first' ? null : await all.picture('the garden')
      await all.is({ pictureId: before })
      const pictureId = await all.picture(seen)
      await all.is({ pictureId })
      expect(await all.seen()).toMatchObject({ name: NAME, pictureId: before })
      await all.asks()
      expect(await onlyCase(all.lakshmi.call)).toMatchObject({ part: 'picture', othersCanSee: false })
      await all.decides(answer)
      expect(await all.cases()).toEqual([])
      expect(await all.seen()).toMatchObject({ name: NAME, pictureId: answer === 'open' ? pictureId : before })
      const river = await all.picture('the river')
      await all.is({ pictureId: river })
      expect(await all.seen()).toMatchObject({ name: NAME, pictureId: river })
    })
  })
})

it.each(ANSWERS)('a city is asked about with all that stands there, and the answer is: %s', async (answer) => {
  const pictureId = await all.picture('the garden')
  await all.is({ pictureId })
  const city = { name: `Town ${BAD}`, country: 'IN' }
  await all.is({ pictureId, city })
  await all.asks()
  const one = await onlyCase(all.lakshmi.call)
  expect(one).toMatchObject({ part: null, othersCanSee: false })
  expect(must(await lookAt(all.lakshmi.call, one.id)).words).toContain(city.name)
  await all.decides(answer)
  expect(await all.cases()).toEqual([])
  expect(await all.seen()).toMatchObject({ name: NAME, pictureId })
  const shown = await all.world.db.query('select city_name as city from person where id = $1', [all.arjun.id])
  expect(shown.rows).toEqual([{ city: answer === 'open' ? city.name : null }])
  await all.is({ pictureId })
  expect(await all.reads()).toBe(NAME)
})

it('nothing waits of a name that others read again, though a look holds a newer picture', async () => {
  const garden = await all.picture('the garden')
  await all.is({ pictureId: garden })
  await all.says(all.suresh, 'other')
  await all.says(all.kavya, 'intimate')
  await all.asks()
  expect(await all.cases()).toHaveLength(2)
  await all.is({ pictureId: await all.picture('the river') })
  await all.is({ pictureId: await all.picture(BAD) })
  expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
  await all.asks()
  expect(await onlyCase(all.lakshmi.call)).toMatchObject({ part: 'picture' })
})
