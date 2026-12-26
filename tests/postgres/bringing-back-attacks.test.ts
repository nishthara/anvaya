import type { CircleId } from '@anvaya/shared'
import { expect, it } from 'vitest'
import { bringBack } from '../support/closing'
import { realDatabase } from './support/database'
import { meetings } from './support/meetings'
import type { Family } from './support/writes'

const database = realDatabase()
const { meetWith, meetClosing } = meetings(database)

/** Another circle of the same people, which somebody closed. */
async function closedOne({ arjun, ravi, meera, diya, circle }: Family): Promise<void> {
  const { pool } = database()
  await pool.query(
    `with old as (insert into circle (name, closed_at) values ('Old ' || $5, now()) returning id, closed_at)
    insert into circle_member (circle_id, person_id, role, removed_at)
    select old.id, who.id, who.role, old.closed_at from old,
      (values ($1::uuid, 'core'), ($2, 'core'), ($3, 'member'), ($4, 'member')) as who (id, role)`,
    [arjun.id, ravi.id, meera.id, diya.id, circle.id],
  )
}
async function idOf({ circle }: Family): Promise<CircleId> {
  const { rows } = await database().pool.query<{ id: CircleId }>(`select id from circle where name = 'Old ' || $1`, [
    circle.id,
  ])
  if (!rows[0]) throw new Error('There is no closed one')
  return rows[0].id
}

it.each(
  `startCircle acceptInvitation removeChild becomeParent leaveCircle removeMember closeCircle lendVoice takeVoiceBack
  sendLetter createPost askParent`.split(/\s+/),
)(
  'bringing one back and %s never wait for each other',
  async (other) => {
    for (const who of ['ravi', 'arjun'] as const)
      expect(
        await meetWith(async (family) => bringBack(family[who].call, { id: await idOf(family) }), other, closedOne),
      ).toEqual([])
  },
  300_000,
)

it('bringing one back, and somebody else who was in it closing their account, never wait for each other', async () => {
  expect(
    await meetClosing(async (family) => {
      await closedOne(family)
      return bringBack(family.arjun.call, { id: await idOf(family) })
    }),
  ).toEqual([])
}, 300_000)
