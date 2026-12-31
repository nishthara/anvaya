import type { CircleId, Input, Output, PersonId, TurnId } from '@anvaya/shared'
import { holdAlone } from '../../access/in-line'
import { isStillCore } from '../../access/core-member'
import { mayHearOnceShown } from '../../access/hearing'
import { tellNew, whileWatched } from '../../access/sight'
import { isTurnDown } from '../../access/taken-down'
import type { DatabasePort } from '../../integrations/ports'
import { named } from '../named'
import { microseconds, pageFrom, placeIn } from '../page'
import type { Place } from '../page'
import { isoTime } from '../time'
import { holdThing } from './things'

type Hidden = Output<'seeHiddenStories'>['items'][number]
interface Story {
  actor: PersonId
  circleId: CircleId
  turnId: TurnId
}

const AT = microseconds('turn.created_at')
const IS_STORY = `turn.kind = 'story' and turn.speaker_confirmed_by is not null`
const IN_CIRCLE = 'turn join thread on thread.id = turn.thread_id'

/**
 * A story, for whoever runs its circle. Whoever told or asked for it keeps it. A post or a memory is for
 * `takenDown.takeOut`. A row in `taken_out` is all that hides it, so nothing else that closes a story is lifted here.
 */
export function createHiding(db: DatabasePort) {
  /** The circle first, as whoever leaves it or stops running it. */
  const changes = (story: Story, change: (tx: DatabasePort) => Promise<PersonId[] | null>) =>
    db.transaction(async (tx): Promise<'done' | 'not_found'> => {
      await holdAlone(tx, [story.circleId])
      if (!(await isStillCore(tx, story.actor, story.circleId))) return 'not_found'
      const which = { kind: 'turn', id: story.turnId } as const
      await holdThing(tx, which)
      const tellers = await whileWatched(tx, [which], () => change(tx))
      if (tellers) await tellNew(tx, tellers)
      return tellers ? 'done' : 'not_found'
    })

  return {
    /** One that is held or down is `not_found`, because nobody may learn of it. Hidden already, it changes nothing. */
    hide: (actor: PersonId, circleId: CircleId, turnId: TurnId) => {
      const story = { actor, circleId, turnId }
      return changes(story, async (tx) => {
        const hidden = await hideOnce(tx, story)
        const isDone = hidden.length > 0 || ((await isHidden(tx, story)) && (await wouldHear(tx, story)))
        return isDone ? hidden : null
      })
    },

    /** Whoever hid it. Shown already, it changes nothing. */
    showAgain: (actor: PersonId, circleId: CircleId, turnId: TurnId) => {
      const story = { actor, circleId, turnId }
      return changes(story, async (tx) => {
        if (!(await wouldHear(tx, story))) return null
        const shown = await tx.query<{ teller: PersonId }>(
          `delete from taken_out using safety_check looked, turn
            where looked.id = taken_out.check_id and looked.turn_id = $1 and turn.id = $1 and taken_out.circle_id = $2
           returning turn.author_id as teller`,
          [turnId, circleId],
        )
        return shown.map(({ teller }) => teller)
      })
    },

    /** The last one told first. Only those that this person could hear if they weren't hidden. Null as in `placeIn`. */
    async hiddenIn(
      viewer: PersonId,
      { circleId, before, limit }: Input<'seeHiddenStories'>,
    ): Promise<Output<'seeHiddenStories'> | null> {
      const from = placeIn(before)
      if (from === undefined) return null
      const rows = await db.query<Hidden & Place>(
        `select turn.id, turn.id as "turnId", ${AT}::text as at, ${isoTime('turn.created_at')} as "toldAt",
                ${named('person')} as teller
           from ${IN_CIRCLE} join person on person.id = turn.author_id
          where thread.circle_id = $2 and ${IS_STORY} and ${mayHearOnceShown('$1')}
            and exists (select 1 from taken_out join safety_check looked on looked.id = taken_out.check_id
                         where looked.turn_id = turn.id and taken_out.circle_id = $2)
            and ($3::bigint is null or (${AT}, turn.id) < ($3::bigint, $4::uuid))
          order by ${AT} desc, turn.id desc limit $5`,
        [viewer, circleId, from?.at ?? null, from?.id ?? null, limit + 1],
      )
      const { shown, next } = pageFrom(rows, limit)
      return { items: shown.map(({ turnId, teller, toldAt }) => ({ turnId, teller, toldAt })), next }
    },
  }
}

async function isHidden(tx: DatabasePort, { circleId, turnId }: Story): Promise<boolean> {
  const hidden = await tx.query(
    `select 1 from taken_out join safety_check looked on looked.id = taken_out.check_id
      where looked.turn_id = $1 and taken_out.circle_id = $2`,
    [turnId, circleId],
  )
  return hidden.length > 0
}

async function wouldHear(tx: DatabasePort, { actor, circleId, turnId }: Story): Promise<boolean> {
  const heard = await tx.query(
    `select 1 from ${IN_CIRCLE} where turn.id = $2 and thread.circle_id = $3 and ${IS_STORY} and ${mayHearOnceShown('$1')}`,
    [actor, turnId, circleId],
  )
  return heard.length > 0
}

/** Also one that they reported themselves. */
async function hideOnce(tx: DatabasePort, { actor, circleId, turnId }: Story): Promise<PersonId[]> {
  const hidden = await tx.query<{ teller: PersonId }>(
    `with hidden as (
       insert into taken_out (check_id, circle_id)
       select id, $2 from safety_check
        where turn_id = $1 and (status = 'fine' or (status in ('reported', 'for_admin', 'disputed')
            and exists (select 1 from report where report.check_id = safety_check.id and report.by_id = $3)))
          and exists (select 1 from ${IN_CIRCLE} where turn.id = $1 and thread.circle_id = $2 and ${IS_STORY}
                         and not ${isTurnDown('turn')})
       on conflict do nothing returning check_id)
     select turn.author_id as teller from hidden, turn where turn.id = $1`,
    [turnId, circleId, actor],
  )
  return hidden.map(({ teller }) => teller)
}
