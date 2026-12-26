import type { NewcomerId } from '@anvaya/shared'
import { expect, it } from 'vitest'
import { send } from '../support/circles'
import { keepFromNewcomer, letNewcomerSee } from '../support/parents'
import { realDatabase } from './support/database'
import { meetings } from './support/meetings'
import type { Family, Write } from './support/writes'

const database = realDatabase()
const { meetWith, meetClosing, meetOne } = meetings(database)

/** Ravi has shown his child to Meera and Arjun. Appa came later, as somebody who may be who was here before. */
async function appaIsNew({ childId, circle, ravi, appaId }: Family): Promise<void> {
  const { pool } = database()
  await pool.query(
    `insert into child_shown (child_id, circle_id, parent_id, person_id, coming_id, is_yes)
     select $1, circle_id, $3, person_id, coming_id, true from circle_member where circle_id = $2 on conflict do nothing`,
    [childId, circle.id, ravi.id],
  )
  await pool.query(
    `update circle_member set was_here_before = true, coming_before = coming_id, coming_id = gen_random_uuid()
      where circle_id = $1 and person_id = $2`,
    [circle.id, appaId],
  )
}
const appasComing = async ({ circle, appaId }: Family): Promise<NewcomerId> => {
  const { rows } = await database().pool.query<{ id: NewcomerId }>(
    'select coming_id as id from circle_member where circle_id = $1 and person_id = $2',
    [circle.id, appaId],
  )
  // Gone already, when the other change came first.
  return rows[0]?.id ?? (crypto.randomUUID() as NewcomerId)
}
const DOES: Record<string, Write> = {
  'a yes to somebody new': async (family) =>
    letNewcomerSee(family.ravi.call, family.childId, await appasComing(family)),
  'a "not now" to somebody new': async (family) =>
    keepFromNewcomer(family.ravi.call, family.childId, await appasComing(family)),
  '"Yes, that’s them"': ({ ravi, circle, meera }) =>
    send(ravi.call, 'changeRelationship', { circleId: circle.id, personId: meera.id, isThem: true }),
}
const OTHERS = `keepChildOut stepBack removeChild leaveCircle removeMember acceptInvitation becomeParent closeCircle
  askForChild sendLetterForChild allowChild keepOutChildren setMyTagOfChild handOver`.split(/\s+/)

it.each(Object.keys(DOES).flatMap((what) => OTHERS.map((other) => [what, other] as const)))(
  '%s and %s never wait for each other',
  async (what, other) => {
    const does = DOES[what]
    if (!does) throw new Error(what)
    const ready = async (family: Family) => {
      await appaIsNew(family)
      if (what.startsWith('"'))
        await database().pool.query(
          'update circle_member set was_here_before = true where circle_id = $1 and person_id = $2',
          [family.circle.id, family.meera.id],
        )
    }
    expect(await meetWith(does, other, ready)).toEqual([])
  },
  300_000,
)

it('a yes to somebody new, and that parent closing their account, never wait for each other', async () => {
  const says = DOES['a yes to somebody new']
  if (!says) throw new Error('none')
  expect(
    await meetClosing(async (family, on) => {
      await appaIsNew(family)
      return says(family, on)
    }),
  ).toEqual([])
}, 300_000)

it.each(['askForChild', 'sendLetterForChild', 'handOver'])(
  'the family of the other tests can still do %s',
  async (what) => {
    expect(await meetOne('markSeen', what)).toEqual([])
  },
  300_000,
)
