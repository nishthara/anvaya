import { describe, expect, it } from 'vitest'
import { removeLetter } from '../support/letters'
import { letItBack } from '../support/taken-down'
import { realDatabase } from './support/database'
import { allFoundFine } from './support/found-fine'
import { CHANGES, meetings } from './support/meetings'
import type { Family, Write } from './support/writes'

const database = realDatabase()
const { meetWith } = meetings(database)

/** Meera's two letters to everyone say what Ravi took down there, so his yes changes all that is to come of them. */
describe('a yes while letters with the same in them are there', () => {
  let down = ''
  let letters: string[] = []
  const run = (text: string, values: unknown[]) => database().pool.query<{ id: string }>(text, values)

  async function isDown({ ravi, arjun, meera, circle, meerasPostId, appaId }: Family) {
    letters = []
    for (const text of ['The rain', 'The rain']) {
      const { rows } = await run(
        'insert into letter (from_id, circle_id, to_everyone, text, sent_at) values ($1, $2, true, $3, now()) returning id',
        [meera.id, circle.id, text],
      )
      const id = rows[0]?.id ?? ''
      letters.push(id)
      // Those that came first in the table are the last ones in the order that everybody else takes.
      const ids = [...Array(3).keys()].map(() => crypto.randomUUID()).sort((one, other) => (one < other ? 1 : -1))
      for (const [n, person] of [ravi.id, arjun.id, appaId].entries()) {
        await run(
          `insert into letter_delivery (id, letter_id, person_id, lands_at, lands_on, told_at)
           values ($1, $2, $3, now() - interval '1 hour', current_date, now())`,
          [ids[n], id, person],
        )
      }
    }
    await allFoundFine(database().pool)
    await run(
      `insert into safety_check (letter_id, author_id, content, status, opened_at)
       select id, from_id, 'the rain', 'fine', now() from letter where id = any($1::uuid[])`,
      [letters],
    )
    const { rows } = await run(
      `insert into taken_down (circle_id, author_id, by_id, guardian_ids, kind, thing_id, content, paths, prints, is_for_child)
       values ($1, $2, $3, array[$3::uuid], 'post', $4, 'the rain', '{}', '{}', true) returning id`,
      [circle.id, meera.id, ravi.id, meerasPostId],
    )
    down = rows[0]?.id ?? ''
    await run('delete from post_circle where post_id = $1', [meerasPostId])
  }
  /** How many of them could still be opened after each yes. */
  let left: number[] = []
  const yes: Write = async ({ ravi }) => {
    const said = await letItBack(ravi.call, down)
    const { rows } = await run(
      'select id from letter_delivery where letter_id = any($1::uuid[]) and removed_at is null',
      [letters],
    )
    left.push(rows.length)
    return said
  }
  CHANGES.removesOne = ({ meera }) => removeLetter(meera.call, letters[1] ?? '')
  CHANGES.saysYes = yes

  it.each(['removesOne', 'leaveCircle', 'removeMember', 'closeCircle', 'removeChild'])(
    'and %s never wait for each other',
    async (other) => {
      expect(await meetWith(yes, other, isDown)).toEqual([])
    },
  )

  it('and it does take them away', async () => {
    left = []
    expect(await meetWith(yes, 'setMyTag', isDown)).toEqual([])
    expect(new Set(left)).toEqual(new Set([0]))
  })

  it('nor while the first to come is held', async () => {
    expect(await meetWith(({ meera }) => removeLetter(meera.call, letters[0] ?? ''), 'saysYes', isDown)).toEqual([])
  })
})
