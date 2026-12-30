import { isToldAtOnce } from '@anvaya/shared'
import type { SafetyCategory } from '@anvaya/shared'
import { isAskedAgain } from '../../access/decided'
import { isPictureIn, partsIn } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import type { Held } from './held'

/**
 * An admin has left it open when somebody said something else of it, and wasn't asked about this. Once they have
 * answered, that is what the case is about.
 */
export async function asksAgain(tx: DatabasePort, held: Held, part: string): Promise<boolean> {
  if (await hasCase(tx, held, [part], `decision <> 'waiting' and ${isAskedAgain}`)) return true
  // It was the name that they left open, and this is said of the picture beside it.
  if (!isPictureIn(held.shown, part)) return false
  return hasCase(
    tx,
    held,
    partsIn(held.shown),
    `why = 'reported' and stands = 'open' and about is distinct from 'intimate'`,
  )
}

/**
 * Of anything but a person, whether or not it closes anything. While its author waits for an answer, an admin also has
 * to know that it is said to be intimate before they give one.
 */
export async function isForAdmins(tx: DatabasePort, held: Held, category: SafetyCategory): Promise<boolean> {
  if (category !== 'intimate') return isToldAtOnce(category)
  return hasCase(tx, held, partsIn(held.shown), `decision = 'waiting' and why = 'disputed'`)
}

async function hasCase(tx: DatabasePort, { thing }: Held, parts: string[], which: string): Promise<boolean> {
  const found = await tx.query(
    `select 1 from admin_case where thing_id = $1 and content = any($2::text[]) and ${which}`,
    [thing.id, parts],
  )
  return found.length > 0
}
