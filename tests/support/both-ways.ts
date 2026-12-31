import { expect } from 'vitest'
import type { DatabasePort } from '../../api/src/integrations/ports'
import type { KeptQuestion } from '../../api/src/core/kept-question'
import { IS_LETTER_THERE } from '../../api/src/core/letters/there'
import { WITH_NEWS } from '../../api/src/core/stories/news'
import { LAST_ARRIVED, TIMELINE } from '../../api/src/core/timelines/entries'
import type { EntryRow } from '../../api/src/core/timelines/entries'
import { WITH_NEW_THINGS } from '../../api/src/core/timelines/new'
import { KEPT } from '../../scripts/kept-questions'

const WAYS = [
  ['arrived', null, null],
  ['arrived', '1996-05-02', '2999-01-01'],
  ['happened', null, null],
  ['happened', '1996-05-02', '1996-05-20'],
] as const
/** Small, so that there are next pages. */
const COUNT = 3

/**
 * Asks every kept question both ways, as everybody there is, and in every way that a timeline can be opened. Whole rows
 * have to be the same, in the same order. Gives back how many rows that were.
 */
export async function bothWays(db: DatabasePort, now = new Date()): Promise<number> {
  let compared = 0
  const tried = new Set<string>()
  async function same<Row>(question: KeptQuestion<Row>, params: readonly unknown[]): Promise<Row[]> {
    const written = await db.query<Row>(question.sql, params)
    const kept = await question.ask(db, params)
    // As text, because the order of what is in a row counts too.
    expect(JSON.stringify(kept), question.name).toBe(JSON.stringify(written))
    compared += kept.length
    tried.add(question.name)
    return kept
  }
  async function everyPage(viewer: string, circle: string | null, [order, from, to]: (typeof WAYS)[number]) {
    let after: readonly unknown[] = [null, null, null]
    let upTo: string | null = null
    for (;;) {
      const asked = [viewer, circle, now.toISOString(), to, upTo, order, ...after, COUNT, null, from]
      const rows: EntryRow[] = await same(TIMELINE, asked)
      const last = rows.at(-1)
      if (!last || rows.length < COUNT) return
      upTo ??= rows[0]?.place[1] ?? null
      after = last.place
    }
  }

  const ids = async (table: string) =>
    (await db.query<{ id: string }>(`select id from ${table} order by id`)).map(({ id }) => id)
  const [people, circles, letters] = [await ids('person'), await ids('circle'), await ids('letter')]
  for (const viewer of people) {
    await same(LAST_ARRIVED, [viewer, circles, now.toISOString(), null, null])
    await same(WITH_NEW_THINGS, [viewer, now.toISOString()])
    await same(WITH_NEWS, [viewer])
    // And one that isn't there, so that it is asked before there are any.
    for (const letter of [...letters, viewer]) {
      for (const circle of circles)
        await same(IS_LETTER_THERE, [letter, circle, viewer, now.toISOString(), now.toISOString()])
    }
    for (const circle of [null, ...circles]) {
      for (const way of WAYS) await everyPage(viewer, circle, way)
    }
  }
  expect([...tried].toSorted(), 'which questions were compared').toEqual(KEPT.map(({ name }) => name).toSorted())
  return compared
}
