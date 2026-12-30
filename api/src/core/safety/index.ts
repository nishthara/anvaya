import type { Agreement, PersonId } from '@anvaya/shared'
import { isoTime } from '../time'
import { createBlocks } from './blocks'
import { createChecking } from './checking'
import type { CheckingNeeds } from './checking'
import { createReports } from './reports'
import type { ReportsNeeds } from './reports'
import { createHiding } from './hiding'

export { CheckNeeded } from './checking'
export { TooLongToShare } from './looking'
export type { Checking } from './checking'
export { forgetSafetyOf, forgetTitlesOf, handOverSafety } from './forgetting'
export { addPerson } from './new-person'
export { isTakenOut } from './taking-out'
export type { SharedFile, Thing, Which } from './things'
export {
  areRecognised,
  besideOf,
  circlesOf,
  contentOf,
  holdThing,
  ownWords,
  printsOf,
  readThing,
  READY,
} from './things'
export { keepForThePolice } from './child-case'
export { closeName } from './opening'
export { reasonToClose } from './closing'
export { createClosedFiles } from './closed-files'
export { holdCheck } from './held'
export type { Held as CheckHeld } from './held'
export { noteWhatIsBeside, noteWhatIsBesideNow } from './beside'
export { watched } from './watched'

interface SafetyNeeds extends CheckingNeeds, Omit<ReportsNeeds, 'open' | 'look' | 'settleEverywhere'> {
  /** Only for whoever shares something: whether AI types out pages here. */
  typesOutPages: boolean
}

/**
 * Whatever others may see is looked at first, and what they say about it afterwards.
 * Owns: safety_check, safety_left, safety_look, safety_spending, closed_file, report, block, taken_out, child_case.
 */
export function createSafety(needs: SafetyNeeds) {
  const { db, messageMostSeconds, storyMostSeconds, typesOutPages } = needs
  const checking = createChecking(needs)
  return {
    ...checking,
    limits: {
      ...{ messageSeconds: messageMostSeconds, storySeconds: storyMostSeconds },
      ...(typesOutPages && { typesOutPages: true as const }),
    },
    reports: createReports({
      ...needs,
      open: checking.open,
      look: (what) => checking.lookAgain(what),
      settleEverywhere: checking.settleEverywhere,
    }),
    blocks: createBlocks(db),
    hiding: createHiding(db),

    async agreement(personId: PersonId): Promise<Agreement> {
      const [person] = await db.query<Agreement>(
        `select ${isoTime('agreed_at')} as "agreedAt" from person where id = $1`,
        [personId],
      )
      return person ?? { agreedAt: null }
    },
    agree: async (personId: PersonId): Promise<void> => {
      await db.query('update person set agreed_at = coalesce(agreed_at, now()) where id = $1', [personId])
    },
  }
}

export type Safety = ReturnType<typeof createSafety>
