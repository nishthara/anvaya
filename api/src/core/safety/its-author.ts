import type { PersonId } from '@anvaya/shared'
import { checkFor } from '../../access/safe'
import { tellNew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'
import type { Which } from './things'

/**
 * An author sees their own thing whatever becomes of it, so `watched` has nothing to tell them. They hear here how a
 * check ended that they know of. Never what a report began or undid: the moment alone would tell when somebody did that.
 */
export async function tellWhoWaits(tx: DatabasePort, { kind, id }: Which): Promise<void> {
  const waiting = await tx.query<{ author: PersonId }>(
    `update safety_check set is_awaited = false where ${kind}_id = $1 and is_awaited and author_id is not null
     returning author_id as author`,
    [id],
  )
  await tellNew(
    tx,
    waiting.map(({ author }) => author),
  )
}

/** For what an admin decides. */
export async function tellingItsAuthor<T>(tx: DatabasePort, which: Which, change: () => Promise<T>): Promise<T> {
  const before = await labelOf(tx, which)
  const outcome = await change()
  const after = await labelOf(tx, which)
  if (after?.author && after.label !== before?.label) await tellNew(tx, [after.author])
  return outcome
}

async function labelOf(tx: DatabasePort, { kind, id }: Which) {
  const [found] = await tx.query<{ author: PersonId | null; label: string | null }>(
    `select author_id as author, ${checkFor({ kind, id: '$1' }, 'looked.author_id')}::text as label
       from safety_check looked where looked.${kind}_id = $1`,
    [id],
  )
  return found
}
