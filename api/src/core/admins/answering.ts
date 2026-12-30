import { isNameLet, isUnansweredChildCase } from '../../access/decided'
import { REPORTED_BY } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import type { Case } from './case'
import type { Older } from './holds'

/** As SQL: a no holds for every name that ever stood beside the picture at one, but for one that has had a yes. */
const WITH_NAME = `case when name_beside is null or ${isNameLet('admin_case.name_beside')} then no_to_names
  else array_append(array_remove(no_to_names, name_beside), name_beside) end`
/** As SQL: they have had their answer now, and are one of two no more. */
const WHO_SAID_CHILD = `select ${REPORTED_BY} from report join safety_check looked on looked.id = report.check_id
  where looked.thing_id = admin_case.thing_id and report.content = admin_case.content
    and report.category = 'child_sexual' and ${REPORTED_BY} is not null and ${REPORTED_BY} <> all(said_child)`

/**
 * One answer is for all that its author made of it before. Only the newest words were asked about, so only those can
 * open. The older ones stay closed, and what is kept of them stays too. What was asked about since goes on waiting.
 * An older picture that nothing closed yet isn't closed by a yes to a newer one. It waits for an answer of its own.
 */
async function closeOlder(tx: DatabasePort, { id, what, part }: Case, isYes: boolean): Promise<Older[]> {
  return tx.query<Older>(
    `update admin_case set decision = 'closed', stands = 'closed', closes_nothing = false, is_disputed = false, version = version + 1,
            no_to_names = case when closes_nothing then no_to_names else ${WITH_NAME} end
      where thing_id = $1 and not (closes_nothing and $4) and (part is null or part is not distinct from $3) and (opened_at, id) < (select opened_at, id from admin_case where id = $2) and ${isUnansweredChildCase()}
     returning content, child_case_id as "childCaseId"`,
    [what.id, id, part, isYes],
  )
}

/** A yes also ends each no that was given before this was asked. One given since stands, however often this is said. */
const endOlderNoes = (tx: DatabasePort, { id, what }: Case) =>
  tx.query(
    `update admin_case set said_no_at = null
      where thing_id = $1 and said_no_at < (select opened_at from admin_case where id = $2)`,
    [what.id, id],
  )

/** They closed it because of a picture that stood beside it, which stays closed. */
const freeName = (tx: DatabasePort, { what, content }: Case) =>
  tx.query(
    'update admin_case set no_to_names = array_remove(no_to_names, $2) where thing_id = $1 and $2 = any(no_to_names)',
    [what.id, content],
  )

/** Also of whoever has closed their account since. */
const noteHeard = (tx: DatabasePort, { what, content }: Case) =>
  tx.query(
    `update report set heard = true from safety_check looked
      where looked.id = report.check_id and looked.thing_id = $1 and report.content = $2 and category = 'child_sexual'`,
    [what.id, content],
  )

/**
 * When both are asked about the same words, a yes is first about the child alone. The order holds, and the case goes on
 * as one about that, until an admin decides it once more. Like all that is added to it, an answer is a new version, so
 * that the other admin sees it before they say something else. What a report was about stays with it, so that they are
 * asked about something intimate only once. Returns the older cases that this answers too.
 */
export async function answer(tx: DatabasePort, held: Case, decision: 'open' | 'closed'): Promise<Older[]> {
  await tx.query(
    `update admin_case set is_disputed = false, version = version + 1,
            is_ordered = case when why = 'order' then $2 = 'closed' else is_ordered end,
            decision = case when why = 'child' and is_ordered then 'closed' else $2 end,
            stands = case when why = 'child' and is_ordered then 'closed' else $2 end,
            answered_for = whole, stays_closed = false, closes_nothing = false,
            no_to_names = case when $2 = 'closed' then ${WITH_NAME} else array_remove(no_to_names, name_beside) end,
            said_child = case when why = 'child' and part = 'picture' then said_child || array(${WHO_SAID_CHILD}) else said_child end,
            said_no_at = case when why <> 'child' then said_no_at when $2 = 'closed' then clock_timestamp() end,
            about = case when why = 'reported' and not coalesce(stands = 'open' and about = 'intimate', false) then $3 else about end,
            why = case when why = 'child' and is_ordered and $2 = 'open' then 'order' else why end
      where id = $1`,
    [held.id, decision, held.about],
  )
  if (decision === 'open') await freeName(tx, held)
  if (held.why === 'child' && held.part === 'picture') await noteHeard(tx, held)
  if (held.why !== 'child') return []
  if (decision === 'open') await endOlderNoes(tx, held)
  return closeOlder(tx, held, decision === 'open')
}
