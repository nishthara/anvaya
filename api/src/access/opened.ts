import type { DatabasePort } from '../integrations/ports'
import type { CheckedKind } from './safe'

/** Since when others can see something that was found fine, as SQL over its id. Null when it is in no circle. */
const FROM: Partial<Record<CheckedKind, string>> = {
  post: `coalesce((select reply_opens_at from post where id = one.id), (select min(shared_at) from post_circle where post_id = one.id))`,
  memory: '(select min(shared_at) from memory_circle where memory_id = one.id)',
  letter: '(select opens_at from letter where id = one.id)',
  turn: '(select coalesce(opens_at, now()) from turn where id = one.id)',
}

/**
 * Writes down when others can see it for the first time, which may lie ahead: see `wasOpened`. After every change to a
 * wait, and once it was found fine. What nobody saw before it was stopped was never open.
 */
export const noteWhenItOpens = (tx: DatabasePort, { kind, id }: { kind: CheckedKind; id: string }): Promise<void> =>
  noteWhenTheyOpen(tx, kind, [id])

/** The same for many of one kind, in one question. */
export async function noteWhenTheyOpen(tx: DatabasePort, kind: CheckedKind, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return
  await tx.query(
    `with it as (select one.id, ${FROM[kind] ?? 'now()'} as opens from unnest($1::uuid[]) one (id))
     update safety_check set opened_at = case when it.opens is not null then greatest(it.opens, now()) end from it
      where ${kind}_id = it.id and status = 'fine' and (opened_at is null or opened_at > now())`,
    [ids],
  )
}

/** For a check that is no longer fine, as SQL. Until it opens again, a moment that lay ahead counts for nothing. */
export const ONLY_IF_OPENED = `case when safety_check.opened_at <= now() then safety_check.opened_at end`
