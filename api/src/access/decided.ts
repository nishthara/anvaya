import { TOLD_AT_ONCE } from '@anvaya/shared'
import type { SafetyCategory } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'
import { isNameKind } from './names'
import { isPictureIn, partsIn, wholeOf } from './prints'
import type { Prints } from './prints'

/** The later, the more serious. What isn't here comes before all of them. */
const SERIOUS: SafetyCategory[] = [...TOLD_AT_ONCE, 'intimate', 'child_sexual']
export const seriousnessOf = (category: SafetyCategory) => SERIOUS.indexOf(category) + 1
/** The same, as SQL. */
export const seriousness = (category: string) =>
  `coalesce(array_position(array['${SERIOUS.join("', '")}'], ${category}), 0)`
/** As SQL: what an admin can hear of because of one report, or of two about a name. */
export const isSerious = (category: string) => `${seriousness(category)} > 0`
/** As SQL. */
export const isOneToldAtOnce = (category: string) => `${category} in ('${TOLD_AT_ONCE.join("', '")}')`

/**
 * As SQL over `admin_case`: an admin left it open because of something else, and somebody says now that it is intimate.
 * Nobody has asked them that. What they said holds again as soon as nobody says so any more.
 */
export const isAskedAgain = `(admin_case.why = 'reported' and stands = 'open' and admin_case.about is distinct from 'intimate' and exists (
  select 1 from report said join safety_check reported on reported.id = said.check_id
   where reported.thing_id = admin_case.thing_id and said.content = admin_case.content
     and said.category = 'intimate' and not said.answered))`

/** As SQL over `admin_case`: an admin has said yes to this name of the same person by itself. A no to a picture doesn't end that. */
export const isNameLet = (name: string) => `exists (select 1 from admin_case by_itself
  where by_itself.thing_id = admin_case.thing_id and by_itself.content = ${name} and by_itself.stands = 'open')`

/** As SQL over `admin_case`: somebody or a look says that it is about a child, and no admin has answered yet. */
export const isUnansweredChildCase = (row = 'admin_case') =>
  `(${row}.why = 'child' and ${row}.decision = 'waiting' and ${row}.stands is distinct from 'open')`
/** The same, and it closes what it is about. One person's report of a picture beside a name closes nothing. */
export const isOpenChildCase = (row = 'admin_case') => `(${isUnansweredChildCase(row)} and not ${row}.closes_nothing)`

/**
 * The same, but its author has changed it since, and there is a newer one about that. Only the
 * newest is asked about, but a name and the picture beside it have an answer each. One without a part is about both.
 */
export const isOvertaken = `(${isUnansweredChildCase()} and exists (
  select 1 from admin_case newer where newer.thing_id = admin_case.thing_id and ${isUnansweredChildCase('newer')}
    and (admin_case.part is null or newer.part is not distinct from admin_case.part)
    and (newer.opened_at, newer.id) > (admin_case.opened_at, admin_case.id)))`

/**
 * While a child case about this thing waits, while a no to one stands, or while an order does, whatever it said
 * then, nothing opens it: no look, no report that is taken back, no other words, and no answer to another case. Whoever
 * writes 'fine' asks this first, and writes what it answers instead. The database asks again and refuses. With
 * 'for_admin' other words change nothing later either. A name would then be gone for good, unless there is an order.
 */
export async function closedForAdmins(tx: DatabasePort, thingId: string): Promise<'held' | 'for_admin' | null> {
  const [closed] = await tx.query<{ isForGood: boolean; waits: boolean }>(
    `select coalesce(bool_or(is_ordered or (not ${isNameKind('kind')}
              and (said_no_at is not null or (${isOpenChildCase()} and said_child <> '{}')))), false) as "isForGood",
            coalesce(bool_or(${isOpenChildCase()}), false) as waits
       from admin_case where thing_id = $1`,
    [thingId],
  )
  if (closed?.isForGood) return 'for_admin'
  return closed?.waits ? 'held' : null
}

/** Whether a no about a child stands, so that a yes to anything else would open nothing. */
export async function isAfterANo(tx: DatabasePort, thingId: string): Promise<boolean> {
  const noes = await tx.query(
    `select 1 from admin_case where thing_id = $1 and said_no_at is not null
        and not ${isNameKind('kind')} limit 1`,
    [thingId],
  )
  return noes.length > 0
}

/**
 * What an admin decided about a thing while it said exactly this. Null when nobody has. It holds also while the case
 * waits once more, until somebody closes it by saying that it is about a child, but not while `isAskedAgain`. A no to a
 * name or a picture holds whatever stands beside it, a no to a picture also for the name that stood there
 * unless an admin has let that through, and a yes for all that the admin saw. With `part` it is what holds
 * for a report of that: then a yes to a picture is one wherever it stands.
 */
export async function decidedByAdmin(
  tx: DatabasePort,
  thingId: string,
  prints: Prints,
  part?: string,
): Promise<'open' | 'closed' | null> {
  const whole = wholeOf(prints)
  const found = await tx.query<{ content: string; stands: 'open' | 'closed'; answeredFor: string }>(
    `select content, stands, coalesce(answered_for, content) as "answeredFor" from admin_case
      where thing_id = $1 and content = any($2::text[]) and stands is not null and not ${isAskedAgain}
     union all
     select content, 'closed', '' from admin_case where thing_id = $1 and no_to_names && $2::text[]`,
    [thingId, part === undefined ? partsIn(prints) : [part, whole]],
  )
  if (found.some(({ stands }) => stands === 'closed')) return 'closed'
  const isOpen = found.some(
    ({ content, answeredFor }) => answeredFor === whole || (content === part && isPictureIn(prints, part)),
  )
  return isOpen ? 'open' : null
}

/**
 * As SQL, of a report: it is about a picture or a recording among these, so it counts whatever the words beside it say,
 * and a yes to that file answers it. Any other report is about the words alone.
 */
export const isOfItsFiles = (paths: string) =>
  `(report.category in ('intimate', 'child_sexual') and report.paths && ${paths}::text[])`
