import type { PersonId, SafetyReason } from '@anvaya/shared'
import { decidedByAdmin } from '../../access/decided'
import type { DatabasePort } from '../../integrations/ports'
import type { TellAdmins } from '../admins'
import { keepForThePolice } from './child-case'
import { closeForAChild } from './closing-for-a-child'
import { isSound } from './due'
import { MOST_TRIES, whatWentWrong } from './failures'
import type { Looking } from './looking'
import { lastToReport } from './reported'
import { isForOthers } from './rounds'
import { contentOf, holdThing, readThing } from './things'
import type { Thing, Which } from './things'

export interface GivingReasonsNeeds {
  db: DatabasePort
  linkSecret: string
  tellAdmins: TellAdmins
  now: () => Date
}

/**
 * For what only an admin may open now. The dearer models look at it for them, and all that comes of it are reasons.
 * Whatever they answer, it stays closed.
 */
export async function giveReasons(needs: GivingReasonsNeeds, looking: Looking): Promise<void> {
  const { db, linkSecret, tellAdmins, now } = needs

  /** As it was when somebody disputed or reported it. Null once it says something else. */
  async function read(
    tx: DatabasePort,
    what: Which,
    content: string,
  ): Promise<(Thing & { isHopeless: boolean }) | null> {
    const thing = await readThing(tx, what)
    if (!thing || (await contentOf(linkSecret, thing)) !== content) return null
    // Whoever gave a name isn't always whose it is.
    const [check] = await tx.query<{ by: PersonId | null; isHopeless: boolean }>(
      `select author_id as by, attempts + 1 >= ${String(MOST_TRIES)} as "isHopeless" from safety_check where ${what.kind}_id = $1`,
      [what.id],
    )
    return { ...thing, author: thing.author ?? check?.by ?? null, isHopeless: Boolean(check?.isHopeless) }
  }

  async function reasonsFor(what: Which, content: string): Promise<SafetyReason[]> {
    const thing = await read(db, what, content)
    // Nobody pays again for what is said in it, as with any other doubt that waited. Nor for more useless answers.
    if (!thing || thing.isHopeless || thing.files.some(isSound)) return []
    const reported = await lastToReport(db, thing)
    if (reported?.isOfAChild) return []
    if (!isForOthers(await looking.at(thing), reported !== null)) return []
    const payer = reported ? reported.by : thing.payer
    const seen = await looking.at({ ...thing, payer }, reported ? 'reported' : 'doubts')
    if (seen.about === 'child_sexual') await tellOfAChild(what, content, seen.reasons)
    return seen.reasons
  }

  async function tellOfAChild(what: Which, content: string, reasons: SafetyReason[]): Promise<void> {
    await db.transaction(async (tx) => {
      await holdThing(tx, what)
      const thing = await read(tx, what, content)
      if (!thing || (await decidedByAdmin(tx, what.id, content)) === 'open') return
      await keepForThePolice(tx, thing)
      await tellAdmins(tx, { ...thing, content, about: 'child_sexual', reasons }, 'child')
      await closeForAChild(tx, what, now())
    })
  }

  for (const { caseId, what, content } of await tellAdmins.reasons.take(db)) {
    try {
      await tellAdmins.reasons.give(db, caseId, await reasonsFor(what, content))
    } catch (error) {
      await tellAdmins.reasons.tryLater(db, caseId, whatWentWrong(error).wasPaid)
    }
  }
}
