import { LetterDraftId } from '@anvaya/shared'
import type { PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'

/** Only its writer ever sees a draft. */
export async function isDrafting(db: DatabasePort, personId: PersonId, draftId: string): Promise<boolean> {
  if (!LetterDraftId.safeParse(draftId).success) return false
  return (await db.query('select 1 from letter_draft where id = $1 and writer_id = $2', [draftId, personId])).length > 0
}
