import type { DatabasePort } from '../../integrations/ports'
import { reasonToClose } from './closing'
import { FOR_GONE } from './money'
import type { Thing, Which } from './things'

/**
 * Whoever said last that these words are intimate. They pay for the second look, so that nobody can use up another's
 * share of the day. Null when no look can open it: whatever two people reported, and anything about a picture. Null as
 * well when anybody ever said that a child is in it, because then no other model may see it.
 */
export async function whoReportedWords(
  db: DatabasePort,
  thing: Thing,
  content: string,
): Promise<{ by: string } | null> {
  if ((await reasonToClose(db, thing, content)) !== 'look') return null
  const last = await lastToReport(db, thing)
  return last?.isOfAChild ? null : { by: last?.by ?? FOR_GONE }
}

/** Null when nobody ever did. */
export async function lastToReport(
  db: DatabasePort,
  { kind, id }: Which,
): Promise<{ by: string; isOfAChild: boolean } | null> {
  const [last] = await db.query<{ by: string | null; isOfAChild: boolean }>(
    `select by_id as by, bool_or(category = 'child_sexual') over () as "isOfAChild"
       from report join safety_check looked on looked.id = report.check_id
      where looked.${kind}_id = $1 order by reported_at desc limit 1`,
    [id],
  )
  return last ? { ...last, by: last.by ?? FOR_GONE } : null
}
