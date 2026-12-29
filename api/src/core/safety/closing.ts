import type { PersonId, SafetyCategory } from '@anvaya/shared'
import { decidedByAdmin, isOfItsFiles, isOneToldAtOnce, seriousness } from '../../access/decided'
import { isName } from '../../access/names'
import { pictureIn } from '../../access/prints'
import type { Prints } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import type { TellAdmins } from '../admins'
import { keepForThePolice } from './child-case'
import { createClosedFiles } from './closed-files'
import { NOT_INTIMATE_UP_TO } from './rules'
import { whatIsSaidOfPerson } from './said-of-person'
import type { Thing } from './things'

/** Null once they have closed their account. What they said counts all the same. */
type Sayer = PersonId | null
interface Said {
  people: number
  isIntimate: boolean
  ofAChild: Sayer[]
  /** The most serious of these. */
  toldAtOnce: SafetyCategory | null
}

/**
 * What was said of anything but a person, as it is now. What an admin has let through since counts no more.
 * What is about a picture stays true for as long as that is in it, whatever the words beside it say.
 */
async function reportsOf(tx: DatabasePort, { kind, id, files }: Thing, content: Prints) {
  const [said] = await tx.query<Said>(
    `select (count(distinct by_id) + count(*) filter (where by_id is null))::int as people,
            coalesce(bool_or(category = 'intimate'), false) as "isIntimate",
            coalesce(json_agg(by_id) filter (where category = 'child_sexual'), '[]') as "ofAChild",
            (array_agg(category order by ${seriousness('category')} desc)
               filter (where ${isOneToldAtOnce('category')}))[1] as "toldAtOnce"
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
export async function sayItIsOfAChild(tx: DatabasePort, thing: Thing, content: string): Promise<Sayer[]> {
  if (thing.kind === 'person') return (await whatIsSaidOfPerson(tx, thing.id, content)).ofAChild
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
): Promise<'admin' | 'two' | 'waits' | 'intimate' | 'look' | null> {
  if (thing.kind === 'person') return (await whatIsSaidOfPerson(tx, thing.id, content)).closes
  const decided = await decidedByAdmin(tx, thing.id, content)
  if (decided !== null) return decided === 'closed' ? 'admin' : null
  const said = await reportsOf(tx, thing, content)
  if (said.people > 1) return 'two'
  if (!said.isIntimate || isName(thing)) return null
  return thing.files.length > 0 ? 'intimate' : 'look'
}

export const isPictureLet = async (tx: DatabasePort, thing: Thing, content: string): Promise<boolean> =>
  pictureIn(content) !== '' && (await decidedByAdmin(tx, thing.id, content, pictureIn(content))) === 'open'

/** An admin let exactly this through, and nothing else closes a file that is in it. */
export async function isLetThrough(tx: DatabasePort, thing: Thing, content: string): Promise<boolean> {
  if ((await decidedByAdmin(tx, thing.id, content)) !== 'open') return false
  // A yes to the name lets no picture through that waits for its own, nor the other way round.
  if (thing.kind === 'person' && (await reasonToClose(tx, thing, content)) !== null) return false
  const paths = thing.files.map(({ path }) => path)
  return !(await createClosedFiles(tx).isClosedBesides(paths, thing))
}

/** Once it was found fine. */
export async function staysClosed(tx: DatabasePort, thing: Thing, content: string, intimate: number): Promise<boolean> {
  const why = await reasonToClose(tx, thing, content)
  return why === 'look' ? intimate > NOT_INTIMATE_UP_TO : why !== null
}

/** The most serious that somebody says of it, and that no admin has answered. */
async function whatIsSaid(tx: DatabasePort, thing: Thing, content: Prints) {
  if (thing.kind === 'person') {
    const { tells, closes } = await whatIsSaidOfPerson(tx, thing.id, content)
    return tells.map((one) => ({ ...one, closesNothing: closes === null }))
  }
  const said = await reportsOf(tx, thing, content)
  const about = said.ofAChild.length > 0 ? 'child_sexual' : said.isIntimate ? 'intimate' : said.toldAtOnce
  return about ? [{ part: content, about, closesNothing: false }] : []
}

/**
 * Only what somebody said is serious goes to an admin. The rest waits for its author. A name and a picture beside it
 * have a case each. `part` is what somebody has just said something of. Null comes back when nobody was told of that.
 */
export async function tellOfReports(
  tx: DatabasePort,
  tellAdmins: TellAdmins,
  thing: Thing,
  content: Prints,
  part?: string,
): Promise<string | null> {
  let caseId: string | null = null
  for (const { part: one, about, closesNothing } of await whatIsSaid(tx, thing, content)) {
    // Not only at a report: a change can bring together what two people have said.
    if (about === 'child_sexual') await keepForThePolice(tx, thing)
    const told = await tellAdmins(
      tx,
      { ...thing, content, part: one, about, closesNothing: closesNothing && about === 'child_sexual' },
      about === 'child_sexual' ? 'child' : 'reported',
    )
    if (part === undefined || one === part) caseId = told
  }
  return caseId
}
