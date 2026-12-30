import type { PersonId, SafetyCategory } from '@anvaya/shared'
import { isName } from '../../access/names'
import { isOneOf, partOf, REPORTED_BY } from '../../access/prints'
import type { Prints } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import type { Held } from './held'
import type { Which } from './things'

/** `part`: of a person their name or their picture, and of anything else all of it. */
export interface Said extends Held {
  part: string
}

/**
 * What a report is about. Once a name is closed, nobody sees it any more. Then whoever had reported it says more of what
 * they reported, and not of what stands there instead.
 */
export async function whatTheySay(tx: DatabasePort, held: Held, category: SafetyCategory, by: PersonId): Promise<Said> {
  const isOfBefore = isName(held.thing) && !held.isSeen && (await hasSaidOfNewest(tx, held.thing, by)) !== null
  const { seen, shown } = isOfBefore ? { seen: held.thing, shown: held.content } : held
  return { ...held, seen, shown, part: partOf(shown, category) }
}

/** Its fingerprints, if they have said something of a name that is closed now, or of the picture beside it. */
export async function hasSaidOfNewest(db: DatabasePort, { id }: Pick<Which, 'id'>, by: PersonId) {
  const [closed] = await db.query<{ content: Prints }>(
    `select content from safety_check looked where thing_id = $1 and shown_content is null and exists (
       select 1 from report where report.check_id = looked.id and ${REPORTED_BY} = $2
                              and ${isOneOf('report.content', 'looked.content')})`,
    [id, by],
  )
  return closed?.content ?? null
}

/** The picture of a person is reported by itself, whatever else is there. */
export const pathsOf = ({ kind, files }: Held['seen']) => (kind === 'person' ? [] : files.map(({ path }) => path))

/** As SQL: the column of whoever says it. */
export type Who = 'by_id' | 'picture_by'
export const whoSays = (isOfPicture: boolean): Who => (isOfPicture ? 'picture_by' : 'by_id')
