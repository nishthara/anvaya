import type { Consent, Input, PersonId } from '@anvaya/shared'
import { holdAllOfTheirsAlone } from './access/in-line'
import { readConsents, setConsent } from './core/consent'
import { forgetConversationsOf } from './core/helper'
import { forgetWhatAiMadeOf } from './core/readings'
import type { Trash } from './core/trash'
import type { DatabasePort } from './integrations/ports'
import type { Jobs } from './jobs'

export interface ConsentDoor {
  see: (personId: PersonId) => Promise<Consent[]>
  choose: (personId: PersonId, choice: Input<'setConsent'>) => Promise<void>
}

interface ConsentNeeds {
  db: DatabasePort
  jobs: Pick<Jobs, 'beginAgain'>
  trash: Trash
  wake: () => void
  background: (work: Promise<void>) => void
}

/** A no takes everything along that AI made, in one transaction. A yes has it made again. */
export function createConsent({ db, jobs, trash, wake, background }: ConsentNeeds): ConsentDoor {
  const whatAiMadeOf = (tx: DatabasePort, personId: PersonId) => ({
    forget: async () => {
      await forgetConversationsOf(tx, personId)
      await forgetWhatAiMadeOf(tx, trash, personId)
    },
    makeAgain: () => jobs.beginAgain(tx, personId),
  })
  return {
    see: (personId) => readConsents(db, personId),
    choose: async (personId, choice) => {
      await db.transaction(async (tx) => {
        // Whoever asks AI for something of theirs is in one of these.
        if (!choice.granted) await holdAllOfTheirsAlone(tx, personId)
        await setConsent(tx, personId, choice, whatAiMadeOf(tx, personId))
      })
      background(trash.empty())
      wake()
    },
  }
}
