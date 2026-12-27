import type { AddedThing, PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'
import { isDownIn } from './taken-down'
import type { Viewer } from './viewer'

const MAKER = { post: 'author_id', memory: 'owner_id' } as const

/** Whether this viewer added it to their Just me, as SQL. That opens nothing: may they see it, is another question. */
export const isAdded = (kind: AddedThing['kind'], id: string, viewer: Viewer) =>
  `exists (select 1 from just_me added where added.${kind}_id = ${id} and added.person_id = ${viewer})`

/** The mark on what somebody sees, as SQL. It is about nobody but themselves, so nobody else ever gets it. */
export const inJustMe = (kind: AddedThing['kind'], id: string, viewer: Viewer) =>
  `case when ${isAdded(kind, id, viewer)} then true end as "inJustMe"`

const isIn = (circle: string, viewer: Viewer) => `exists (
  select 1 from circle_member mine
   where mine.circle_id = ${circle} and mine.person_id = ${viewer} and mine.removed_at is null)`

/** Their own, and in no circle where they are now, as SQL over the table of its kind. Where it was taken down, it isn't. */
export const isTheirsAlone = (kind: 'post' | 'memory', viewer: Viewer) => `(${kind}.${MAKER[kind]} = ${viewer}
  and not exists (select 1 from ${kind}_circle at
    where at.${kind}_id = ${kind}.id and ${isIn('at.circle_id', viewer)} and not ${isDownIn('at', kind)}))`

/** A letter they sent, or that was for them alone, from a circle where they aren't any more, as SQL over `letter`. */
export const isLetterFromElsewhere = (viewer: Viewer) => `(not ${isIn('letter.circle_id', viewer)}
  and (letter.from_id = ${viewer} or not letter.to_everyone))`

/** Before something of theirs is shared. Where it stood until now, it stays. It must be held. */
export async function staysInJustMe(
  tx: DatabasePort,
  owner: PersonId,
  { kind, id }: { kind: 'post' | 'memory'; id: string },
): Promise<void> {
  await tx.query(
    `insert into just_me (person_id, ${kind}_id) select $1, id from ${kind} where id = $2 and ${isTheirsAlone(kind, '$1')}
     on conflict do nothing`,
    [owner, id],
  )
}

/** Takes out what they added themselves. Whether it was there makes no difference. */
export async function dropAdded(
  tx: DatabasePort,
  personId: PersonId,
  { kind, id }: { kind: AddedThing['kind']; id: string },
): Promise<void> {
  await tx.query(`delete from just_me where person_id = $1 and ${kind}_id = $2`, [personId, id])
}
