import type { PersonId, ThreadId } from '@anvaya/shared'
import { isWaiting, mayHear } from '../../access/hearing'
import { wasOpened } from '../../access/safe'
import { isTurnDown } from '../../access/taken-down'
import type { DatabasePort } from '../../integrations/ports'

/**
 * Why they can't write on under their own question or story yet. `still_working` when it has never been open to the other, or
 * waits. `taken_out` when it is down and nobody could tell what a reply is about: below a question they may still say
 * thank you once there is a story that they hear.
 */
export async function whyFirstHeld(
  tx: DatabasePort,
  threadId: ThreadId,
  author: PersonId,
): Promise<'still_working' | 'taken_out' | null> {
  const held = await tx.query<{ isDown: boolean }>(
    `select ${isTurnDown('turn')} as "isDown" from turn join thread on thread.id = turn.thread_id
      where thread.id = $1 and turn.author_id = $2 and turn.kind <> 'reply'
      and (not ${wasOpened({ kind: 'turn', id: 'turn.id' })} or ${isWaiting('turn')}
        or (${isTurnDown('turn')} and (turn.kind = 'story' or not exists (
          select 1 from turn where turn.thread_id = thread.id and turn.kind = 'story' and ${mayHear('$2')}))))`,
    [threadId, author],
  )
  if (held.length === 0) return null
  return held.every(({ isDown }) => isDown) ? 'taken_out' : 'still_working'
}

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
