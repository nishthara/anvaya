import type { AdminCase, PersonId, SafetyThing } from '@anvaya/shared'
import { isAfterANo, isOpenChildCase } from '../../access/decided'
import { nameIn, partOf, unseenIn, wholeOf } from '../../access/prints'
import type { Prints } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import { besideOf, holdThing, keepForThePolice, noteWhatIsBeside, printsOf, readThing } from '../safety'
import type { Thing } from '../safety'
import type { TellAdmins } from './opening'

const MOST_DISPUTES = 2
/** What waits only for an admin has a status of its own, and its author gets it out of that by nothing they do. */
const DISPUTED = `case when status = 'for_admin' then status else 'disputed' end`
/** Nobody has closed it, or it waits already. What is asked as a child case is kept, so only of what others are to see. */
const isNothingToAsk = ({ status }: Held, { isShared }: Thing, isOfAChild: boolean) =>
  ['checking', 'waiting', 'too_long', 'taken_back', 'disputed', 'fine'].includes(status) || (isOfAChild && !isShared)

interface Held {
  id: string
  status: string
  content: string
  /** What others go on reading meanwhile. */
  shown: string | null
  about: AdminCase['about']
}

interface Needs {
  linkSecret: string
  tellAdmins: TellAdmins
}

export async function disputeOnce(
  tx: DatabasePort,
  { linkSecret, tellAdmins }: Needs,
  author: PersonId,
  what: SafetyThing,
): Promise<'disputed' | 'nothing_new' | 'not_found'> {
  await holdThing(tx, what)
  await noteWhatIsBeside(tx, linkSecret, what)
  const [check] = await tx.query<Held>(
    `select id, status, content, shown_content as shown, about from safety_check where ${what.kind}_id = $1 and author_id = $2 for update`,
    [what.id, author],
  )
  const thing = check && (await readThing(tx, what))
  if (!thing) return 'not_found'
  const isOfAChild = await isAfterANo(tx, what.id)
  if (isNothingToAsk(check, thing, isOfAChild)) return 'nothing_new'
  const content = isOfAChild || what.kind === 'person' ? await printsOf(linkSecret, thing) : check.content
  // Asked first, so that repeating it doesn't make an admin look again.
  const part = await whatToAsk(tx, what.id, { ...check, content })
  if (part === null) return 'nothing_new'
  const caseId = isOfAChild
    ? await askOfToday(tx, { linkSecret, tellAdmins }, { ...thing, author }, { ...check, content })
    : await tellAdmins(tx, { ...thing, author, content, part, about: check.about }, 'disputed')
  const [disputed] = await tx.query<Pick<AdminCase, 'decision'>>(
    'update admin_case set disputes = least(disputes + 1, $2), is_disputed = true where id = $1 returning decision',
    [caseId, MOST_DISPUTES],
  )
  await tx.query(`update safety_check set status = ${DISPUTED}, disputed_from = status where id = $1`, [check.id])
  if (disputed && disputed.decision !== 'waiting') await tellAdmins.again(tx, caseId)
  return 'disputed'
}

/**
 * Only a yes about a child ends a no about one. So an admin is asked that of what the thing says today, and it is kept
 * like all that they are asked so. Nobody has looked at it since the no.
 */
async function askOfToday(
  tx: DatabasePort,
  { linkSecret, tellAdmins }: Needs,
  thing: Thing,
  { id, content }: Held,
): Promise<string> {
  await keepForThePolice(tx, thing)
  await tx.query('update safety_check set content = $2, beside = $3 where id = $1', [
    id,
    content,
    await besideOf(linkSecret, thing),
  ])
  const caseId = await tellAdmins(tx, { ...thing, content, about: 'child_sexual' }, 'child')
  // An older yes to these words answers nothing any more, and what waited before the no has to be asked after it.
  await tx.query(
    `update admin_case set stands = nullif(stands, 'open'), opened_at = clock_timestamp(), version = version + 1 where id = $1`,
    [caseId],
  )
  return caseId
}

/**
 * Of a name and the picture beside it, what is closed: by an admin first, then by what was reported, and then as the look
 * found it. Null when they have asked about that often enough, or are still waiting. Beside something else than what the
 * admin saw then, they can always ask: nobody loses their name for good because of what stood there once.
 */
async function whatToAsk(
  tx: DatabasePort,
  thingId: string,
  { content, shown, about }: { content: Prints; shown: Prints | null; about: AdminCase['about'] },
): Promise<string | null> {
  const unseen = unseenIn(content, shown)
  const parts = unseen.length > 0 ? unseen : [wholeOf(content)]
  const asked = await tx.query<Asked>(
    `select content, stands is not distinct from 'closed' or ${isOpenChildCase()} as "isClosed", not (is_disputed and decision = 'waiting')
              and (disputes < $3 or coalesce(answered_for, content) <> $4) as "mayBeAsked"
       from admin_case where thing_id = $1 and content = any($2::text[]) order by array_position($2::text[], content) desc for update`,
    [thingId, parts, MOST_DISPUTES, wholeOf(content)],
  )
  const mayAsk = (part: string) => asked.find((one) => one.content === part)?.mayBeAsked !== false
  const closed = asked.filter(({ isClosed }) => isClosed).map((one) => one.content)
  // A no to a picture closed the name, too.
  const name = nameIn(content)
  if (parts.includes(name) && (await isClosedBeside(tx, thingId, name))) closed.push(name)
  if (closed.length > 0) return closed.find(mayAsk) ?? null
  const part = (await mostReported(tx, thingId, parts)) ?? whatIsHeld(content, parts, about)
  return mayAsk(part) ? part : null
}

/** By a look, which is about all of it: the name or the picture, if that is new, or else all that is there, such as a city. */
function whatIsHeld(content: Prints, unseen: string[], about: AdminCase['about']): string {
  const part = partOf(content, about)
  return unseen.includes(part) ? part : (unseen[0] ?? wholeOf(content))
}

interface Asked {
  content: string
  isClosed: boolean
  mayBeAsked: boolean
}

async function isClosedBeside(tx: DatabasePort, thingId: string, name: string): Promise<boolean> {
  const noes = await tx.query(`select 1 from admin_case where thing_id = $1 and $2 = any(no_to_names) limit 1`, [
    thingId,
    name,
  ])
  return noes.length > 0
}

async function mostReported(tx: DatabasePort, thingId: string, parts: string[]): Promise<string | null> {
  const [said] = await tx.query<{ content: string }>(
    `select report.content from report join safety_check looked on looked.id = check_id
      where thing_id = $1 and report.content = any($2::text[]) and not answered
      group by report.content order by count(*) desc, array_position($2::text[], report.content) limit 1`,
    [thingId, parts],
  )
  return said?.content ?? null
}
