import { beforeEach, describe, expect, it } from 'vitest'
import { removeLetter, takeBack } from '../support/letters'
import { createMemory, put } from '../support/memories'
import { realDatabase } from './support/database'
import { allFoundFine } from './support/found-fine'
import { CHANGES, meetings } from './support/meetings'
import type { Family, Write } from './support/writes'

const database = realDatabase()
const { meetWith, meetClosing } = meetings(database)

let letterId = ''
/** Whether it worked each time. A pair where it never does would prove nothing. */
let did: boolean[] = []
const noted =
  (does: Write): Write =>
  async (family, on) => {
    const done = await does(family, on)
    did.push(done.ok)
    return done
  }
/** Meera wrote it to Ravi, for his child. */
const wrote =
  (landsIn: string) =>
  async ({ meera, ravi, circle, childId }: Family): Promise<void> => {
    const { rows } = await database().pool.query<{ id: string }>(
      `with letter as (
         insert into letter (from_id, circle_id, to_everyone, text, sent_at, child_id)
         values ($1, $2, false, 'The rain', now() - interval '2 hours', $4) returning id),
       checked as (
         insert into safety_check (letter_id, author_id, content, status, opened_at)
         select id, $1, 'the rain', 'fine', now() - interval '2 hours' from letter)
       insert into letter_delivery (letter_id, person_id, lands_at, lands_on)
       select id, $3, now() + $5::interval, current_date from letter returning letter_id as id`,
      [meera.id, circle.id, ravi.id, childId, landsIn],
    )
    letterId = rows[0]?.id ?? ''
    await allFoundFine(database().pool)
  }
beforeEach(() => {
  did = []
})
const landed = wrote('-1 hour')
const onItsWay = wrote('2 days')

const removes = noted(({ meera }) => removeLetter(meera.call, letterId))
const removesHis: Write = ({ ravi }) => removeLetter(ravi.call, letterId)
const takesItBack = noted(({ meera }) => takeBack(meera.call, letterId))
CHANGES.keepsTheLetter = ({ ravi, circle }) =>
  createMemory(ravi.call, { title: 'New', circleIds: [circle.id], things: [put('letter', letterId)] })
CHANGES.removesHis = removesHis

const OTHERS = ['leaveCircle', 'closeCircle', 'keepChildOut', 'sendLetterForChild']

describe('a letter goes', () => {
  it.each([...OTHERS, 'removeMember', 'removeChild', 'takeYesToAiBack', 'keepsTheLetter', 'removesHis'])(
    'and removing it and %s never wait for each other',
    async (other) => {
      expect(await meetWith(removes, other, landed)).toEqual([])
      expect(did).toContain(true)
    },
  )
  it.each(OTHERS)('and taking it back and %s never wait for each other', async (other) => {
    expect(await meetWith(takesItBack, other, onItsWay)).toEqual([])
    expect(did).toContain(true)
  })
  it.each([
    ['removing it', removes, landed],
    ['its reader removing it', removesHis, landed],
    ['taking it back', takesItBack, onItsWay],
  ] as const)('and %s and closing an account never wait for each other', async (_what, does, before) => {
    expect(await meetClosing(does, before)).toEqual([])
  })
})
