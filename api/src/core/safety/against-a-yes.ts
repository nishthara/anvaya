import type { PersonId, SafetyCategory } from '@anvaya/shared'
import { decidedByAdmin } from '../../access/decided'
import { isName } from '../../access/names'
import type { DatabasePort } from '../../integrations/ports'
import type { TellAdmins } from '../admins'
import { tellOfReports } from './closing'
import { asksAgain } from './said-to-admins'
import type { Said } from './what-they-say'

/** What somebody says of something that an admin has let through. */
export function createAgainstAYes(tellAdmins: TellAdmins) {
  async function staysLetThrough(tx: DatabasePort, held: Said, by: PersonId, isOfAChild: boolean): Promise<boolean> {
    if ((await decidedByAdmin(tx, held.thing.id, held.shown, held.part)) !== 'open') return false
    if (isOfAChild && !isName(held.thing) && (await closesAnew(tx, held, by))) return false
    if (isOfAChild) await tellThatTheySay(tx, held, by)
    await noteAnswered(tx, held, by)
    return true
  }

  /**
   * Of a person: the admins hear what `whatFollows` says, and it closes only if that says so. An admin's yes stands
   * against what is said of the same part, but whoever speaks can be the second one of the two.
   */
  async function hearOfPerson(tx: DatabasePort, held: Said, by: PersonId, category: SafetyCategory): Promise<void> {
    const isNewQuestion = category === 'intimate' && (await asksAgain(tx, held, held.part))
    if (category === 'child_sexual') await tellThatTheySay(tx, held, by)
    else {
      const caseId = await tellOfReports(tx, tellAdmins, held.seen, held.shown, held.part)
      if (caseId !== null && isNewQuestion) await askOnceMore(tx, caseId)
    }
    if ((await decidedByAdmin(tx, held.thing.id, held.shown, held.part)) === 'open') await noteAnswered(tx, held, by)
  }

  /** Unless it is a case of its own, which waits already, as of a picture beside a name that they had left open. */
  async function askOnceMore(tx: DatabasePort, caseId: string): Promise<void> {
    const decided = await tx.query(`select 1 from admin_case where id = $1 and decision <> 'waiting'`, [caseId])
    if (decided.length > 0) await tellAdmins.again(tx, caseId)
  }

  /** An admin's word stands against it, also once a word beside it was changed. */
  const noteAnswered = (tx: DatabasePort, { id, part }: Said, by: PersonId) =>
    tx.query('update report set answered = true where check_id = $1 and $2 in (by_id, picture_by) and content = $3', [
      id,
      by,
      part,
    ])

  /** They haven't said so of exactly this before. Then what an admin decided doesn't stand any more. */
  async function closesAnew(tx: DatabasePort, { thing, part }: Said, by: PersonId): Promise<boolean> {
    const closed = await tx.query(
      `update admin_case set stands = null where thing_id = $1 and content = $2 and not $3 = any(said_child) returning 1`,
      [thing.id, part, by],
    )
    return closed.length > 0
  }

  /** An admin always hears of it, whatever was decided before. */
  async function tellThatTheySay(tx: DatabasePort, { seen, shown, part }: Said, by: PersonId): Promise<void> {
    const caseId = await tellOfReports(tx, tellAdmins, seen, shown, part)
    if (caseId === null) return
    const [told] = await tx.query<{ decision: string }>(
      `update admin_case set said_child = array_append(array_remove(said_child, $2), $2)
        where id = $1 returning decision`,
      [caseId, by],
    )
    if (told && told.decision !== 'waiting') await tellAdmins.again(tx, caseId)
  }

  return { staysLetThrough, tellThatTheySay, hearOfPerson, askOnceMore }
}
