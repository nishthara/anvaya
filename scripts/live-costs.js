import { nameOf } from './live-statements.js'

/**
 * What Postgres itself counts for each statement, when it has pg_stat_statements and we may read that. Asked without
 * the texts, which Postgres would have to fetch from a file. Only a few of them are asked for, once, at the very end.
 */

/** @typedef {{ id: string, times: number, planned: number, ran: number, jit: number, rows: number, read: number }} Cost in milliseconds */
/** @typedef {import('pg').Client} Client */

const DEAREST = 15
const SEEN = 10

const WHERE_IT_IS = `
  select quote_ident(nspname) || '.pg_stat_statements' as it,
         pg_has_role(current_user, 'pg_read_all_stats', 'usage') as all
    from pg_extension join pg_namespace on pg_namespace.oid = extnamespace where extname = 'pg_stat_statements'`
const counted = (/** @type {string} */ it) => `
  select queryid::text as id, sum(calls)::float8 as times, sum(rows)::float8 as rows,
         sum(total_plan_time)::float8 as planned, sum(total_exec_time)::float8 as ran,
         sum(jit_generation_time + jit_inlining_time + jit_optimization_time + jit_emission_time)::float8 as jit,
         sum(shared_blks_read)::float8 as read
    from ${it}(false)
   where toplevel and queryid is not null and dbid = (select oid from pg_database where datname = current_database())
   group by 1`
const textsOf = (/** @type {string} */ it) =>
  `select queryid::text as id, min(query) as text from ${it}(true) where queryid = any ($1::bigint[]) group by 1`

/** @param {Client} on @returns {Promise<{ it: string, hasAll: boolean, before: Cost[] } | null>} null when it isn't there */
export async function countFromNow(on) {
  const { rows } = await on.query(WHERE_IT_IS)
  const it = rows[0]?.it
  return it ? { it, hasAll: rows[0].all, before: (await on.query(counted(it))).rows } : null
}

/** @param {Client} on @param {{ it: string, before: Cost[] }} from @param {Set<string>} seen */
export async function costsSince(on, { it, before }, seen) {
  const costs = dearest(before, (await on.query(counted(it))).rows, seen)
  const { rows } = await on.query(textsOf(it), [costs.map(({ id }) => id)])
  const names = new Map(rows.map(({ id, text }) => [id, nameOf(String(text))]))
  return costs.map((cost) => ({ ...cost, name: names.get(cost.id) ?? '' }))
}

/** @param {Cost[]} before @param {Cost[]} after @param {Set<string>} seen those that were at work when we looked */
export function dearest(before, after, seen) {
  const old = new Map(before.map((cost) => [cost.id, cost]))
  const costs = after
    .map((cost) => without(cost, old.get(cost.id)))
    .filter(({ times }) => times > 0)
    .toSorted((a, b) => b.planned + b.ran - a.planned - a.ran)
  const others = costs.slice(DEAREST).filter(({ id }) => seen.has(id))
  return [...costs.slice(0, DEAREST), ...others.slice(0, SEEN)]
}

/** @param {Cost} now @param {Cost} [then] @returns {Cost} */
function without(now, then) {
  if (!then || then.times > now.times) return now
  return {
    id: now.id,
    times: now.times - then.times,
    planned: now.planned - then.planned,
    ran: now.ran - then.ran,
    jit: now.jit - then.jit,
    rows: now.rows - then.rows,
    read: now.read - then.read,
  }
}
