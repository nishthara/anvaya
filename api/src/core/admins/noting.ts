import { isOfItsFiles, isUnansweredChildCase } from '../../access/decided'
import { isOneOf, partsIn } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import { printsOf } from '../safety'
import type { Thing } from '../safety'
import type { Case } from './case'
import type { Older } from './holds'

/** What people said has had its answer. A yes closes nothing any more because of it. */
export async function noteReports(
  tx: DatabasePort,
  linkSecret: string,
  held: Case,
  { thing, isYes, older }: { thing: Thing | null; isYes: boolean; older: Older[] },
): Promise<void> {
  const { what, content, whole } = held
  const parts = thing && what.kind === 'person' ? partsIn(await printsOf(linkSecret, thing)) : []
  const files = thing && !(what.kind === 'person' && content !== whole) ? thing.files : []
  // Closing says nothing against an answer about something else that it said before.
  await tx.query(
    `update report set answered = $3 where check_id = (select id from safety_check where thing_id = $1)
        and (content = $2 or ($3 and content = any($5)) or (${isOfItsFiles('$4')} and $3 and not exists (
              select 1 from admin_case where thing_id = $1 and content = report.content and ${isUnansweredChildCase()})))`,
    [
      ...[what.id, content, isYes, files.map(({ path }) => path)],
      // One from before is about all of it.
      [...older.map((one) => one.content), ...(whole === null ? parts : [])],
    ],
  )
  if (!isYes || what.kind !== 'person') return
  if (held.part !== null) await keepTheOther(tx, held, parts)
  await answerOfOnePerson(tx, held, parts)
}

/** As SQL: all that stood there with the case at $1, and what stands there now, as $2. */
const THERE = `($2::text[] || (select stood_there from admin_case where id = $1))`

/** A yes opens only what it is about. What was closed beside it stays so for as long as its own case waits. */
const keepTheOther = (tx: DatabasePort, { id, what, content }: Case, parts: string[]) =>
  tx.query(
    `update admin_case set stays_closed = true
      where thing_id = $3 and id <> $1 and content <> $4 and decision = 'waiting' and not closes_nothing
        and content = any(${THERE}) and not exists (select 1 from safety_check looked
                         where looked.thing_id = $3 and ${isOneOf('admin_case.content', 'looked.shown_content')})`,
    [id, parts, what.id, content],
  )

/**
 * It also answers what only one person said of the other of the two. Else that one word would wait for ever, and somebody
 * else alone could close each new picture with it. What two people said of the other waits for an answer of its own.
 */
const answerOfOnePerson = (tx: DatabasePort, { id, what, content, part }: Case, parts: string[]) =>
  tx.query(
    `update report set before_yes = true
      where check_id = (select id from safety_check where thing_id = $3)
        and (content = $4 or (content = any(${THERE}) and ($5 or (
              select count(*) from report other where other.check_id = report.check_id and other.content = report.content
                 and not other.answered and not other.before_yes) < 2)))`,
    [id, parts, what.id, content, part === null],
  )
