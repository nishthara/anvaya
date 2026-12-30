import type { ChildId, CircleId, LetterId, PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'
import { placesOfPost, UNDER } from './seeing-replies'

type What = 'circle' | 'child'
type How = 'key share' | 'share' | 'no key update' | 'update'
/** Beside others who do no harm to each other, or alone: then whoever comes later waits until this is done. */
type Place = 'beside_others' | 'alone'

/** As SQL, for a `with`: gets in line for these. Which ones they are is asked of the table of the same name. */
export const lineFor = (what: What, which: string, place: Place) => `materialized (
  select pg_advisory_xact_lock${place === 'alone' ? '' : '_shared'}(hashtextextended('${what}/' || id, 0))
    from (select id from ${what} where ${which} order by id) those)`

/**
 * As SQL: holds these circles or children until the change is done. Everybody gets in line first, and there whoever came
 * first goes first: a change that is alone in it waits only for those that have begun. Always the circles, by their ids,
 * before anything else, and then the children. Nobody who is beside others may ask to be alone later on.
 */
export const holding = (what: What, which: string, how: How, place: Place = 'beside_others') => `
  with line as ${lineFor(what, which, place)}
  select id from ${what} where (${which}) and (select count(*) from line) >= 0 order by id for ${how}`

const THESE = 'id = any($1::uuid[])'

/** What somebody changes in circles, beside all others who do. */
export const holdBeside = (tx: DatabasePort, circleIds: readonly CircleId[], how: Exclude<How, 'update'>) =>
  tx.query(holding('circle', THESE, how), [circleIds])

/** Whoever is taken out, what is closed, hidden, deleted or taken back: nobody who comes later goes before this. */
export const holdAlone = (tx: DatabasePort, circleIds: readonly CircleId[], how: How = 'no key update') =>
  tx.query(holding('circle', THESE, how, 'alone'), [circleIds])

/** For a no of theirs that counts in every circle where they are or were. */
export const holdAllOfTheirsAlone = (tx: DatabasePort, person: PersonId) =>
  tx.query(
    holding('circle', 'id in (select circle_id from circle_member where person_id = $1)', 'no key update', 'alone'),
    [person],
  )

/** Where it is, and where its replies are: one can stand in a circle that the thing has already left. */
const wherever = (kind: 'post' | 'memory') => `id in (
  ${kind === 'post' ? placesOfPost('$1') : 'select circle_id from memory_circle where memory_id = $1'}
  union all select reply_in from post where ${UNDER[kind]} = $1)`

/** For something that its author deletes, or takes out of a circle. Comes before the thing itself is held. */
export const holdWhereItIsAlone = (tx: DatabasePort, kind: 'post' | 'memory', id: string) =>
  tx.query(holding('circle', wherever(kind), 'no key update', 'alone'), [id])

/** The same for a letter, for whoever takes it back or removes it. It is in one circle, or in none once that is gone. */
export const holdItsCircleAlone = (tx: DatabasePort, letterId: LetterId) =>
  tx.query(holding('circle', 'id = (select circle_id from letter where id = $1)', 'no key update', 'alone'), [letterId])

/** Changes something about them, or takes them out of somewhere. Their circles are held by now. */
export const holdChildren = (tx: DatabasePort, which: string, params: readonly unknown[]) =>
  tx.query<{ id: ChildId }>(holding('child', which, 'update', 'alone'), params)
