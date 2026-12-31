import type { CircleId, OpenedAgain, PersonId, TakenDown } from '@anvaya/shared'
import { holdBeside } from '../../access/in-line'
import type { Counting } from '../../access/counting'
import { isStillCore } from '../../access/core-member'
import { mayOpenAgain } from '../../access/opening-again'
import { isBlocked, nameFor } from '../../access/safe'
import { tellNew, whileWatched } from '../../access/sight'
import { isStillIn } from '../../access/still-in'
import type { DatabasePort } from '../../integrations/ports'
import { contentOf, holdCheck } from '../safety'
import type { Checking } from '../safety'
import { isoTime } from '../time'
import type { Trash } from '../trash'
import { endIfChanged } from './ended'
import { openAgain } from './opening-again'
import { onceRecognised, takeDownOnce, takeOutOnce } from './taking'
import type { Taking } from './taking'
import { forgetHidden, unlessMoved } from './there'
import type { What } from './there'

export interface TakenDownNeeds {
  db: DatabasePort
  linkSecret: string
  trash: Pick<Trash, 'add'>
  counting: Pick<Counting, 'within'>
  /** What goes out is known again wherever it comes back. */
  safety: Pick<Checking, 'recogniseAt'>
  /** The two admins hear that something waits. */
  noteWaiting: (tx: DatabasePort, takenDownId: string) => Promise<void>
  wake: () => void
  now: () => Date
}
type Asked = Omit<Taking, 'now'>

/** As SQL over `down`: a reply that nobody took out. It waits for a yes of its own, see `keepRepliesDown`. */
const WAITS_BY_ITSELF = '(cardinality(down.paths) = 0 and cardinality(down.prints) > 0)'

/**
 * As SQL over `down`: a reply or a turn that others couldn't have found yet, or one that waited for a yes of its own and that its
 * writer has deleted since.
 */
const IS_UNHEARD_OF = `case when exists (select 1 from post where id = down.thing_id)
  then exists (select 1 from post left join safety_check said on said.post_id = post.id and said.opened_at <= now()
                where post.id = down.thing_id and post.reply_in is not null and (post.reply_opens_at > now() or said.id is null))
  when exists (select 1 from turn where id = down.thing_id)
  then not exists (select 1 from turn join safety_check said on said.turn_id = turn.id and said.opened_at <= now()
                    where turn.id = down.thing_id and coalesce(turn.opens_at <= now(), true))
  else ${WAITS_BY_ITSELF} end`

type GoesOnce<T> = (tx: DatabasePort, linkSecret: string, taking: Taking & { isTried: boolean }) => Promise<T>

/** As SQL over `thread`: nobody asked for it, also once it is a story of its own. */
const IS_A_SIDE = "not exists (select 1 from turn asked where asked.thread_id = thread.id and asked.kind = 'question')"

/** So that nobody clears a circle. */
const TAKEN_A_DAY = 5
/** As many as somebody can dispute. */
const ASKED_A_DAY = 10

/**
 * What a parent takes down where their child is allowed, and what whoever runs a circle takes out of it. It is no report: no
 * case, no copy. Its author can't tell the two apart, or they'd learn that there is a child.
 * Owns: taken_down.
 */
export function createTakenDown({ db, linkSecret, trash, counting, safety, noteWaiting, wake, now }: TakenDownNeeds) {
  return {
    async takeDown(taking: Asked): Promise<'taken' | 'not_found' | 'too_many_tries'> {
      const outcome = await counting.within(
        [{ kind: 'take_down', of: taking.by, most: TAKEN_A_DAY }],
        () => goesOut(taking, takeDownOnce),
        (done) => done === 'taken',
      )
      return outcome === 'again' ? 'taken' : outcome
    },

    /** For a core member, as often as they need to. */
    takeOut: (taking: Asked): Promise<'taken' | 'not_found'> => goesOut(taking, takeOutOnce),

    /** The last one first, for the circles that they are still in, or still run when they took it out for that. */
    of: async (by: PersonId): Promise<TakenDown[]> => {
      const all = await db.query<Omit<TakenDown, 'said'> & { said: TakenDown['said'] | null }>(
        `select down.id, down.kind,
                down.stood_under is not null as "isReply",
                (select case when turn.kind <> 'story' then turn.kind when ${IS_A_SIDE} then 'side' else 'story' end
                   from turn join thread on thread.id = turn.thread_id
                  where down.kind = 'turn' and turn.id = down.thing_id) as said,
                down.circle_id as "circleId", ${isoTime('down.taken_at')} as "takenAt",
                json_build_object('personId', person.id, 'name', ${nameFor('person', '$1')}) as author,
                (down.lifted_at is null and down.asked_at is not null and not ${isBlocked('person.id', '$1')}) as "isAskedFor",
                ${mayOpenAgain('down', '$1', '$2')} as "mayOpen", down.lifted_at is not null as "adminsLetItBack"
           from taken_down down join person on person.id = down.author_id
           join circle_member mine on mine.circle_id = down.circle_id and mine.person_id = $1 and mine.removed_at is null
          where down.by_id = $1 and (down.is_for_child or mine.role = 'core')
            and down.lifted_by is distinct from 'whoever_did' and not (${IS_UNHEARD_OF}) order by down.taken_at desc, down.id`,
        [by, now().toISOString()],
      )
      return all.map(({ said, ...one }) => ({ ...one, ...(said && { said }) }))
    },

    openAgain: (by: PersonId, id: string): Promise<OpenedAgain | null> =>
      openAgain(db, linkSecret, { by, id, now: now() }),

    /** After an admin let it back, it only goes from their list. */
    letItBack: (by: PersonId, id: string): Promise<'back' | 'not_found'> =>
      db.transaction(async (tx) => {
        const [down] = await tx.query<{ circleId: CircleId; isForChild: boolean }>(
          'select circle_id as "circleId", is_for_child as "isForChild" from taken_down where id = $1 and by_id = $2',
          [id, by],
        )
        if (!down) return 'not_found'
        await holdBeside(tx, [down.circleId], 'no key update')
        const may = down.isForChild ? isStillIn(tx, by, [down.circleId]) : isStillCore(tx, by, down.circleId)
        if (!(await may)) return 'not_found'
        await forgetHidden(tx, trash, id, now())
        const lifted = await whileWatched(tx, [{ kind: 'taken_down', id }], () =>
          tx.query<{ author: PersonId }>(
            `update taken_down set lifted_at = coalesce(lifted_at, now()), lifted_by = 'whoever_did'
            where id = $1 and by_id = $2 and lifted_by is distinct from 'whoever_did' returning author_id as author`,
            [id, by],
          ),
        )
        await tellNew(
          tx,
          lifted.map(({ author }) => author),
        )
        return lifted.length > 0 ? 'back' : 'not_found'
      }),

    /** Never says whether anybody is there to read it. */
    ask: (author: PersonId, id: string): Promise<'asked' | 'not_found'> =>
      db.transaction(async (tx) => {
        const [asked] = await tx.query<What>(
          'select kind, thing_id as id from taken_down where id = $1 and author_id = $2',
          [id, author],
        )
        if (!asked) return 'not_found'
        // It can't change while we look whether it is still as it was.
        await holdCheck(tx, linkSecret, asked)
        const [down] = await tx.query<{ by: PersonId | null; isNew: boolean; isHeard: boolean }>(
          `select by_id as by, asked_at is null and lifted_at is null as "isNew",
                  not ${isBlocked('taken_down.author_id', 'taken_down.by_id')} as "isHeard"
             from taken_down where id = $1 and author_id = $2 for update`,
          [id, author],
        )
        if (!down) return 'not_found'
        if (!down.isNew) return 'asked'
        // They open only what they took out.
        await tx.query(
          `update taken_down down set asked_at = now(), may_be_opened = not ${WAITS_BY_ITSELF} where id = $1`,
          [id],
        )
        await endIfChanged(tx, linkSecret, asked)
        if (down.by && down.isHeard) await tellNew(tx, [down.by])
        return 'asked'
      }),

    /** Once, or anew after they changed it, and only while it is what was taken down. An admin's yes never opens anything that they didn't see. */
    async askAdmins(author: PersonId, id: string): Promise<'asked' | 'not_found' | 'look_again' | 'too_many_tries'> {
      const outcome = await counting.within(
        [{ kind: 'ask_it_back', of: author, most: ASKED_A_DAY }],
        () => db.transaction((tx) => askOnce(tx, author, id)),
        (done) => done === 'asked',
      )
      wake()
      return outcome === 'nothing_new' ? 'asked' : outcome
    },
  }

  function goesOut<T>(taking: Asked, once: GoesOnce<T>): Promise<T> {
    return onceRecognised(safety.recogniseAt, (isTried) =>
      unlessMoved(db, (tx) => once(tx, linkSecret, { ...taking, now: now(), isTried })),
    )
  }

  async function askOnce(tx: DatabasePort, author: PersonId, id: string) {
    const [down] = await tx.query<What & { content: string }>(
      'select kind, thing_id as id, content from taken_down where id = $1 and author_id = $2',
      [id, author],
    )
    const held = down && (await holdCheck(tx, linkSecret, down))
    if (held?.author !== author) return 'not_found'
    // Or they'd show an admin something harmless, and put the other back after the yes.
    if ((await contentOf(linkSecret, held.thing)) !== down?.content) return 'look_again'
    const asked = await tx.query(
      `update taken_down set admins_said = 'waiting', admins_asked_at = clock_timestamp(), version = version + 1
        where id = $1 and lifted_at is null and (admins_said is null or admins_said = 'ended') returning 1`,
      [id],
    )
    if (asked.length === 0) return 'nothing_new'
    await noteWaiting(tx, id)
    return 'asked'
  }
}

export type TakenDownDoor = ReturnType<typeof createTakenDown>
