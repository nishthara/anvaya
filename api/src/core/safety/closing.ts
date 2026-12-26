import type { PersonId } from '@anvaya/shared'
import { closedForAdmins, decidedByAdmin, isForAdmins, isOfItsFiles } from '../../access/decided'
import { isName } from '../../access/names'
import type { DatabasePort } from '../../integrations/ports'
import type { TellAdmins } from '../admins'
import { createClosedFiles } from './closed-files'
import { CANT_BE_OPENED, NOT_INTIMATE_UP_TO } from './rules'
import type { Verdict } from './rules'
import type { Thing, Which } from './things'

/**
 * What was said of it as it is now. What an admin has let through since counts no more.
 * What is about a picture stays true for as long as that is in it, whatever the words beside it say.
 */
async function reportsOf(tx: DatabasePort, { kind, id, files }: Thing, content: string) {
  const [said] = await tx.query<{ people: number; isIntimate: boolean; ofAChild: PersonId[] }>(
    `select count(*)::int as people, coalesce(bool_or(category = 'intimate'), false) as "isIntimate",
            coalesce(json_agg(report.by_id) filter (where category = 'child_sexual'), '[]') as "ofAChild"
       from report join safety_check looked on looked.id = report.check_id
      where looked.${kind}_id = $1 and not answered
        and (report.content = $2 or ${isOfItsFiles('$3')})`,
    [id, content, files.map(({ path }) => path)],
  )
  if (!said) throw new Error('Counting gave no answer')
  return said
}

/**
 * Who said so, once that is enough: with another report for a name or a picture, or alone for anything else. One false
 * report would otherwise take somebody's name away in all their circles.
 */
export async function sayItIsOfAChild(tx: DatabasePort, thing: Thing, content: string): Promise<PersonId[]> {
  const said = await reportsOf(tx, thing, content)
  return said.people > 1 || !isName(thing) ? said.ofAChild : []
}

/**
 * Why reports keep something closed. Two people always do. So does one who says that a
 * picture, a film or a voice is intimate, because what the look missed there it would miss again. With words alone, the
 * look decides: `look` means that it has to see them. `for_admin` never comes from here, because nothing here ends it.
 * What an admin decided about exactly this counts for more than any of it.
 */
export async function reasonToClose(
  tx: DatabasePort,
  thing: Thing,
  content: string,
): Promise<'admin' | 'two' | 'intimate' | 'look' | null> {
  const decided = await decidedByAdmin(tx, thing.id, content)
  if (decided !== null) return decided === 'closed' ? 'admin' : null
  const said = await reportsOf(tx, thing, content)
  if (said.people > 1) return 'two'
  if (!said.isIntimate || isName(thing)) return null
  return thing.files.length > 0 ? 'intimate' : 'look'
}

/** An admin let exactly this through, and nothing else closes a file that is in it. */
export async function isLetThrough(tx: DatabasePort, thing: Thing, content: string): Promise<boolean> {
  if ((await decidedByAdmin(tx, thing.id, content)) !== 'open') return false
  const paths = thing.files.map(({ path }) => path)
  return !(await createClosedFiles(tx).isClosedBesides(paths, thing))
}

/** Somebody said once that a child is in it, whatever it said then. So no other model may see it. */
async function wasSaidOfAChild(tx: DatabasePort, { kind, id }: Which): Promise<boolean> {
  const said = await tx.query(
    `select 1 from report join safety_check looked on looked.id = report.check_id
      where looked.${kind}_id = $1 and category = 'child_sexual' limit 1`,
    [id],
  )
  return said.length > 0
}

/** Once it was found fine. Reported words that no other model may see wait for an admin. */
export async function staysClosed(tx: DatabasePort, thing: Thing, content: string, intimate: number): Promise<boolean> {
  const why = await reasonToClose(tx, thing, content)
  if (why === 'look') return intimate > NOT_INTIMATE_UP_TO || (await wasSaidOfAChild(tx, thing))
  return why !== null
}

/**
 * No look opens it, because it is for an admin to say. But when only reports had closed what its author disputed, and
 * all of them were taken back, nobody has to answer that any more.
 */
export async function waitsForAdmin(tx: DatabasePort, thing: Thing, content: string): Promise<boolean> {
  if (!(await isForAdmins(tx, thing.id, content))) return false
  if ((await decidedByAdmin(tx, thing.id, content)) !== null) return true
  const closedByReports = await tx.query(
    `select 1 from safety_check where ${thing.kind}_id = $1 and content = $2 and disputed_from = 'reported'`,
    [thing.id, content],
  )
  return closedByReports.length === 0 || (await reasonToClose(tx, thing, content)) !== null
}

/** What comes of something that nothing else keeps closed. */
export const mayOpen = async (tx: DatabasePort, { id }: Which) => (await closedForAdmins(tx, id)) ?? 'fine'

/** Others could see it before they reported it. So when nobody could look at its words, only the reports close them. */
const mayBeFine = ({ files }: Thing, seen: Verdict) =>
  seen.verdict === 'fine' || (seen === CANT_BE_OPENED && files.length === 0)

/**
 * How a look ends. Reports and admins count for more than it, and what waits for an admin goes on waiting, also when its
 * author changed it and went back.
 */
export async function statusAfter(tx: DatabasePort, thing: Thing, content: string, seen: Verdict) {
  const { verdict, about, intimate } = seen
  const decided = await decidedByAdmin(tx, thing.id, content)
  if (decided === null && about !== 'child_sexual' && (await waitsForAdmin(tx, thing, content))) return 'disputed'
  if (mayBeFine(thing, seen) && (await staysClosed(tx, thing, content, intimate))) return 'reported'
  // Nobody looks a second time at what an admin closed.
  if (verdict === 'unsure' && decided === 'closed') return 'held'
  return ofItself(tx, thing, verdict)
}

/** A doubt waits for a second look only where that could open something. */
async function ofItself(tx: DatabasePort, thing: Thing, verdict: Verdict['verdict']) {
  const status = await mayOpen(tx, thing)
  return verdict === 'fine' || (verdict === 'unsure' && status === 'for_admin') ? status : verdict
}

/** Only what somebody said is serious goes to an admin. The rest waits for its author. */
export async function tellOfReports(
  tx: DatabasePort,
  tellAdmins: TellAdmins,
  thing: Thing,
  content: string,
): Promise<void> {
  const said = await reportsOf(tx, thing, content)
  if (said.ofAChild.length > 0) await tellAdmins(tx, { ...thing, content, about: 'child_sexual' }, 'child')
  else if (said.isIntimate) await tellAdmins(tx, { ...thing, content, about: 'intimate' }, 'reported')
}
