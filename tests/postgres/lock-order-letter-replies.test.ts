import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Circle } from '@anvaya/shared'
import { leaveCircle, newPerson, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { removeLetter, writeTo } from '../support/letters'
import { must } from '../support/people'
import { readsUnder, sendReply, under } from '../support/replies'
import { realDatabase } from './support/database'
import { allFoundFine } from './support/found-fine'
import { inLine } from './support/in-line'
import { CHANGES, meetings } from './support/meetings'
import { createOutside } from './support/servers'
import type { Outside } from './support/servers'
import type { Family, Write } from './support/writes'

const database = realDatabase()

describe('a reply to a letter waits for nobody who waits for it', () => {
  const { meetWith, meetClosing } = meetings(database)
  let letterId = ''
  /** Meera wrote it to Ravi, for his child. It has arrived. */
  const landed = async ({ meera, ravi, circle, childId }: Family): Promise<void> => {
    const { rows } = await database().pool.query<{ id: string }>(
      `with letter as (
         insert into letter (from_id, circle_id, to_everyone, text, sent_at, child_id)
         values ($1, $2, false, 'The rain', now() - interval '2 hours', $4) returning id),
       checked as (
         insert into safety_check (letter_id, author_id, content, status, opened_at)
         select id, $1, 'the rain', 'fine', now() - interval '2 hours' from letter)
       insert into letter_delivery (letter_id, person_id, lands_at, lands_on)
       select id, $3, now() - interval '1 hour', current_date from letter returning letter_id as id`,
      [meera.id, circle.id, ravi.id, childId],
    )
    letterId = rows[0]?.id ?? ''
    await allFoundFine(database().pool)
  }
  const worked: boolean[] = []
  const answers: Write = async ({ ravi, circle }) => {
    const said = await sendReply(ravi.call, circle, under('letter', letterId), { text: 'It still rains' })
    worked.push(said.ok)
    return said
  }
  CHANGES.herLetterGoes = ({ meera }) => removeLetter(meera.call, letterId)
  CHANGES.hisLetterGoes = ({ ravi }) => removeLetter(ravi.call, letterId)

  it.each(['herLetterGoes', 'hisLetterGoes', 'removeChild', 'keepChildOut', 'leaveCircle', 'closeCircle', 'stepBack'])(
    'nor for %s',
    async (other) => {
      expect(await meetWith(answers, other, landed)).toEqual([])
    },
  )
  it('and it is sent', () => {
    expect(worked).toContain(true)
  })
  it('nor for an account that closes', async () => {
    expect(await meetClosing(answers, landed)).toEqual([])
  })
})

/** SPEC 31.32 and 31.34. */
describe('whoever comes second counts', () => {
  let outside: Outside
  let [arjun, meera] = [] as unknown as [Someone, Someone]
  let circle: Circle
  let letterId: string
  beforeEach(async () => {
    await database().pool.query('truncate person, circle cascade')
    outside = createOutside(database())
    const server = outside.startServer()
    arjun = await newPerson(server, 'Arjun')
    meera = await newPerson(server, 'Meera')
    circle = must(await startAlone(arjun.call, 'Raman family'))
    const joins = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`
    await database().pool.query(joins, [circle.id, meera.id])
    letterId = must(await writeTo(arjun.call, circle, meera, 'The rain')).id
    await outside.settle()
  })
  afterEach(async () => {
    await outside.settle()
    expect(outside.problems).toEqual([])
  })
  const left = async () => (await database().pool.query('select 1 from post where reply_in is not null')).rowCount

  it.each([true, false])('the last copy goes, after the reply: %s', async (isAfter) => {
    must(await removeLetter(arjun.call, letterId))
    const said: boolean[] = []
    const both = [
      async () => said.push((await sendReply(meera.call, circle, under('letter', letterId), { text: 'Yes' })).ok),
      async () => must(await removeLetter(meera.call, letterId)),
    ]
    await inLine(database(), { table: 'letter', id: letterId }, ...(isAfter ? both : both.toReversed()))
    await outside.settle()
    // Whoever sent it in time finds it no more either, because the letter has gone.
    expect([await left(), said]).toEqual([0, [false]])
  })

  it.each([true, false])('the other one leaves, after the reply: %s', async (isAfter) => {
    const said: boolean[] = []
    const both = [
      async () => said.push((await sendReply(arjun.call, circle, under('letter', letterId), { text: 'Yes' })).ok),
      async () => must(await leaveCircle(meera.call, circle)),
    ]
    await inLine(database(), { table: 'circle', id: circle.id }, ...(isAfter ? both : both.toReversed()))
    await outside.settle()
    expect(said).toEqual([isAfter])
    expect(await readsUnder(arjun, circle, under('letter', letterId))).toEqual(isAfter ? ['Yes'] : [])
  })
})
