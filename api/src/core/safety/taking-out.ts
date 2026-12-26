import type { CircleId, PersonId } from '@anvaya/shared'
import { isStillCore } from '../../access/core-member'
import { whileWatched } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'
import { holdThing } from './things'
import type { Which } from './things'

interface Story {
  kind: 'turn'
  id: string
}

const IS_THERE = `exists (select 1 from turn join thread on thread.id = turn.thread_id
    where turn.id = $1 and thread.circle_id = $2 and turn.kind = 'story' and turn.speaker_confirmed_by is not null)`

/** A story, for a core member. Whoever told it keeps it. A post or a memory is for `takenDown.takeOut`. */
export function createTakingOut(db: DatabasePort) {
  /** One that is held is `not_found`, because nobody may learn of it. */
  return (actor: PersonId, circleId: CircleId, which: Story): Promise<'removed' | 'not_found'> =>
    db.transaction(async (tx) => {
      await tx.query('select 1 from circle where id = $1 for no key update', [circleId])
      if (!(await isStillCore(tx, actor, circleId))) return 'not_found'
      await holdThing(tx, which)
      return whileWatched(tx, [which], () => takeOut(tx, { actor, circleId, which }))
    })
}

async function takeOut(
  tx: DatabasePort,
  { actor, circleId, which }: { actor: PersonId; circleId: CircleId; which: Story },
): Promise<'removed' | 'not_found'> {
  const taken = await tx.query(
    `insert into taken_out (check_id, circle_id)
         select id, $2 from safety_check
          where turn_id = $1 and (status = 'fine' or (status in ('reported', 'for_admin', 'disputed')
              and exists (select 1 from report where report.check_id = safety_check.id and report.by_id = $3))) and ${IS_THERE}
         on conflict do nothing returning 1`,
    [which.id, circleId, actor],
  )
  return taken.length > 0 ? 'removed' : 'not_found'
}

/** Of a post or memory, from before `taken_down` held that. The thing must be held. */
export async function isTakenOut(tx: DatabasePort, { kind, id }: Which, circleIds: CircleId[]): Promise<boolean> {
  const out = await tx.query(
    `select 1 from taken_out join safety_check looked on looked.id = taken_out.check_id
      where looked.${kind}_id = $1 and taken_out.circle_id = any($2::uuid[])`,
    [id, circleIds],
  )
  return out.length > 0
}
