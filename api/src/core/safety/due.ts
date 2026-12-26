import { isOpenChildCase } from '../../access/decided'
import type { DatabasePort } from '../../integrations/ports'
import { OLD_WORDS_GO } from './looks'
import { OLD_DAYS_GO } from './money'
import { holdThing, readThing } from './things'
import type { SharedFile, Which } from './things'

/** As SQL: nobody has said yet how it is. */
export const PENDING = `status in ('checking', 'waiting', 'too_long')`
/** Whoever is looking has stopped halfway by then. */
export const LONGEST_LOOK = '2 minutes'
const AT_ONCE = 20

/** Nobody else takes the same one meanwhile, so this always ends. One statement does it all, because every minute asks. */
export const takeDue = (db: DatabasePort) =>
  db.query<Which | { kind: 'left'; id: string }>(
    `with gone as (${OLD_DAYS_GO}), forgotten as (${OLD_WORDS_GO}),
     due as (
       update safety_check set next_try_at = now() + $1::interval
        where id = any(array(select id from safety_check where ${PENDING} and next_try_at <= now()
                              order by closed_since, id limit 3 for update skip locked))
       returning kind, thing_id as id, closed_since),
     gone_too as (
       update safety_left set next_try_at = now() + interval '1 hour'
        where id = (select id from safety_left where next_try_at <= now() order by left_at, id limit 1 for update skip locked)
       returning id)
     select kind, id from (select * from due union all select 'left', id, null from gone_too) one
      order by closed_since, id`,
    [LONGEST_LOOK],
  )

/**
 * What waits from a time when nobody could look twice, but not what may show a child. Not a sound either, because its
 * words were thrown away, and nobody pays for them again: that stays closed until its author changes it. While a child
 * case waits, no look could open it, so it has its turn after the admin's answer.
 */
export async function takeUnsure(db: DatabasePort): Promise<void> {
  const waiting = await db.query<Which>(
    `select kind, thing_id as id from safety_check where status = 'unsure' and about is not null and next_try_at < 'infinity'
        and not exists (select 1 from admin_case where admin_case.thing_id = safety_check.thing_id and ${isOpenChildCase()})
      order by closed_since, id limit ${String(AT_ONCE)}`,
  )
  for (const which of waiting) await db.transaction((tx) => take(tx, which))
}

async function take(tx: DatabasePort, which: Which): Promise<void> {
  await holdThing(tx, which)
  const thing = await readThing(tx, which)
  if (!thing) return
  const unsure = `where ${which.kind}_id = $1 and status = 'unsure'`
  if (thing.files.some(isSound)) {
    await tx.query(`update safety_check set next_try_at = 'infinity' ${unsure}`, [which.id])
    return
  }
  await tx.query(
    `update safety_check set status = 'checking', is_awaited = true, pending = $2::jsonb, attempts = 0, began_at = now(), next_try_at = now()
      ${unsure}`,
    [which.id, JSON.stringify(thing)],
  )
}

export const isSound = ({ kind }: SharedFile) => kind !== 'picture' && kind !== 'page'
