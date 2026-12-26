import type { SafetyReason } from '@anvaya/shared'
import type { DatabasePort } from '../../integrations/ports'
import type { Which } from '../safety'

export interface WithoutReasons {
  caseId: string
  what: Which
  content: string
}

const AT_ONCE = 5
/** Whoever is looking has stopped halfway by then. */
const LONGEST_LOOK = '10 minutes'
/** After so many answers that were paid for and no use, an admin decides without any. */
const MOST_WASTED = 5
/** As SQL. What may involve a child is shown to no other model, and with an order there is nothing to weigh. */
const HAS_NONE = `decision = 'waiting' and reasons = '{}' and why in ('disputed', 'reported')`

/** What the second look may do for a case: say why, in words from our list. It never decides one. */
export const forReasons = {
  /** Nobody else takes the same ones meanwhile. */
  take: (db: DatabasePort) =>
    db.query<WithoutReasons>(
      `update admin_case set next_look_at = now() + $1::interval
        where id = any(array(select id from admin_case where ${HAS_NONE} and next_look_at <= now()
                              order by next_look_at, id limit ${String(AT_ONCE)} for update skip locked))
       returning id as "caseId", json_build_object('kind', kind, 'id', thing_id) as what, content`,
      [LONGEST_LOOK],
    ),

  /** Too late once an admin has decided. Without any, nobody asks again. */
  async give(db: DatabasePort, caseId: string, reasons: SafetyReason[]): Promise<void> {
    await db.query(`update admin_case set reasons = $2, next_look_at = 'infinity' where id = $1 and ${HAS_NONE}`, [
      caseId,
      reasons,
    ])
  },

  async tryLater(db: DatabasePort, caseId: string, wasPaid: boolean): Promise<void> {
    await db.query(
      `update admin_case set wasted_looks = wasted_looks + $2::int,
              next_look_at = case when wasted_looks + $2::int >= ${String(MOST_WASTED)} then 'infinity' else now() + interval '1 hour' end
        where id = $1`,
      [caseId, wasPaid ? 1 : 0],
    )
  },
}
