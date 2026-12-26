import type { Letters } from '../core/letters'
import type { Timelines } from '../core/timelines'
import { allow, DONE, orInvalid, orMissing, orRefused } from './results'
import type { Handlers } from './types'

/** Letters, and drafts of them. */
export function createLetterHandlers(letters: Letters, timelines: Timelines) {
  return {
    seeLetters: async (paging, { caller }) => orInvalid(await timelines.letters(caller.personId, paging)),
    seeEnvelopes: (_input, { caller }) => letters.onTheWay(caller.personId),
    seeLetter: async ({ letterId }, { caller }) => orMissing(await letters.see(caller.personId, letterId)),
    takeBackLetter: async ({ letterId }) => {
      allow(await letters.takeBack(letterId), 'taken_back')
      return DONE
    },
    removeLetter: async ({ letterId }, { caller }) => {
      allow(await letters.remove(caller.personId, letterId), 'removed')
      return DONE
    },
    readLetterIn: async (input, { caller }) => orRefused(await letters.readIn(caller.personId, input)),
    seeLetterIn: async (input) => orMissing(await letters.seeIn(input)),
    startLetterDraft: async (input, { caller }) => orRefused(await letters.startDraft(caller.personId, input)),
    seeLetterDraft: ({ draftId }) => letters.seeDraft(draftId),
  } satisfies Partial<Handlers>
}
