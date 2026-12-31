import type { PersonId, ThreadId } from '@anvaya/shared'
import { isWaiting, mayHear } from '../../access/hearing'
import { wasOpened } from '../../access/safe'
import { isTurnDown } from '../../access/taken-down'
import type { DatabasePort } from '../../integrations/ports'

/** Whether their own question or story here has never been open to the other, or still waits, or whether their story is down. */
export const isFirstHeld = async (tx: DatabasePort, threadId: ThreadId, author: PersonId) =>
  (
    await tx.query(
      `select 1 from turn join thread on thread.id = turn.thread_id
        where thread.id = $1 and turn.author_id = $2 and turn.kind <> 'reply'
        and (not ${wasOpened({ kind: 'turn', id: 'turn.id' })} or ${isWaiting('turn')}
          or (turn.kind = 'story' and ${isTurnDown('turn')}))`,
      [threadId, author],
    )
  ).length > 0

/**
 * Whether there is a story, for a word about it. Ask it only while the thread is held. One that they can't hear is the
 * same as none, or the answer would tell them of it.
 */
export const hearsStory = async (tx: DatabasePort, threadId: ThreadId, writer: PersonId) =>
  (
    await tx.query(
      `select 1 from turn join thread on thread.id = turn.thread_id
        where thread.id = $1 and turn.kind = 'story' and ${mayHear('$2')}`,
      [threadId, writer],
    )
  ).length > 0
