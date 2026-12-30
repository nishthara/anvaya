import { partsIn } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import { noteWhatIsBesideNow, printsOf, readThing } from '../safety'
import type { Thing, Which } from '../safety'
import type { Case } from './case'

/** What a case is about, if that is what it still says: the newest, or the name that others see until then. */
export async function readAsItWas(
  db: DatabasePort,
  linkSecret: string,
  { what, content }: Pick<Case, 'what' | 'content'>,
): Promise<Thing | null> {
  for (const thing of [await readThing(db, what), await readThing(db, what, 'shown')]) {
    if (thing && partsIn(await printsOf(linkSecret, thing)).includes(content)) return thing
  }
  return null
}

/** Before an admin sees a case about a name, so that they answer all that stands there now. */
export async function bringUpToDate(db: DatabasePort, linkSecret: string, caseId: string): Promise<void> {
  const [found] = await db.query<{ what: Which }>(
    `select json_build_object('kind', kind, 'id', thing_id) as what from admin_case where id = $1`,
    [caseId],
  )
  if (found) await noteWhatIsBesideNow(db, linkSecret, found.what)
}
