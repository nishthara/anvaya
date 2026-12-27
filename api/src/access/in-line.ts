import type { ChildId, CircleId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'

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

/** Whoever is taken out, what is closed or hidden: nobody who comes later goes before this, however many they are. */
export const holdAlone = (tx: DatabasePort, circleIds: readonly CircleId[], how: How = 'no key update') =>
  tx.query(holding('circle', THESE, how, 'alone'), [circleIds])

/** Changes something about them, or takes them out of somewhere. Their circles are held by now. */
export const holdChildren = (tx: DatabasePort, which: string, params: readonly unknown[]) =>
  tx.query<{ id: ChildId }>(holding('child', which, 'update', 'alone'), params)
