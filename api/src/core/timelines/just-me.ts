import type { AddedThing, CircleId, Input, PersonId } from '@anvaya/shared'
import { maySeeMemory } from '../../access/seeing-memories'
import { holdEveryPlaceOf, mustStillBeHere } from '../../access/still-in'
import type { DatabasePort } from '../../integrations/ports'
import { mayPut } from '../memories'

/**
 * What somebody added to the page that only they see. The rules of each thing decide at every look whether it is there,
 * so nothing here has to follow when it is deleted, hidden or taken back. Nobody else is ever told. Owns: just_me.
 */
export function addToJustMe(
  db: DatabasePort,
  viewer: PersonId,
  what: AddedThing,
  now: Date,
): Promise<'added' | 'not_found'> {
  return db.transaction(async (tx) => {
    await holdEveryPlaceOf(tx, viewer)
    await mustStillBeHere(tx, viewer)
    if (!(await maySeeAndHold(tx, viewer, what, now))) return 'not_found'
    await tx.query(`insert into just_me (person_id, ${what.kind}_id) values ($1, $2) on conflict do nothing`, [
      viewer,
      what.id,
    ])
    return 'added'
  })
}

/** Only their own mark. Whether there was one makes no difference, and says nothing of the thing. */
export async function takeOutOfJustMe(
  db: DatabasePort,
  viewer: PersonId,
  { kind, id }: Input<'takeOutOfJustMe'>,
): Promise<void> {
  await db.query(`delete from just_me where person_id = $1 and ${kind}_id = $2`, [viewer, id])
}

export async function forgetJustMeOf(tx: DatabasePort, personId: PersonId): Promise<void> {
  await tx.query('delete from just_me where person_id = $1', [personId])
}

/**
 * When a circle is deleted for good. What somebody else shared can never come back to them from there, so nothing says any
 * longer that they kept it. It stays when it is in another circle where they are, or were and may come back to.
 */
export async function forgetJustMeIn(tx: DatabasePort, circleId: CircleId): Promise<void> {
  const isNowhereElse = (kind: 'post' | 'memory', maker: 'author_id' | 'owner_id') => `exists (
    select 1 from ${kind} theirs where theirs.id = just_me.${kind}_id and theirs.${maker} <> just_me.person_id
       and not exists (
         select 1 from ${kind}_circle other join circle_member mine on mine.circle_id = other.circle_id
          where other.${kind}_id = theirs.id and other.circle_id <> $1 and mine.person_id = just_me.person_id))`
  await tx.query(
    `delete from just_me where person_id in (select person_id from circle_member where circle_id = $1)
        and (${isNowhereElse('post', 'author_id')} or ${isNowhereElse('memory', 'owner_id')})`,
    [circleId],
  )
}

/** Until the transaction ends, nobody can delete it. A letter counts only once somebody has it. */
async function maySeeAndHold(tx: DatabasePort, viewer: PersonId, what: AddedThing, now: Date): Promise<boolean> {
  if (what.kind !== 'memory') return mayPut(tx, viewer, [what], now)
  await tx.query('select 1 from memory where id = $1 for key share', [what.id])
  const found = await tx.query(`select 1 from memory where memory.id = $2 and ${maySeeMemory('$1')}`, [viewer, what.id])
  return found.length > 0
}
