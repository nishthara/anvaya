/**
 * How a live test says what the database was doing. Anybody can read that, so it is numbers and words from these lists,
 * whatever an answer holds.
 */
export const VERSION = 'server_version_num'
export const SETTINGS = ['shared_buffers', 'effective_cache_size', 'max_connections', 'statement_timeout']
/** How Postgres plans, and what it counts. Some are there only when whoever looks after it wants them. */
export const PLANNING = [
  ...['jit', 'jit_above_cost', 'jit_inline_above_cost', 'jit_optimize_above_cost'],
  ...['work_mem', 'random_page_cost', 'max_parallel_workers_per_gather', 'pg_stat_statements.track_planning'],
]
const STATES = [
  ...['active', 'idle', 'idle in transaction', 'idle in transaction (aborted)'],
  ...['fastpath function call', 'disabled'],
]
const WAITS = [
  ...['Activity', 'BufferPin', 'Client', 'Extension', 'InjectionPoint', 'IO', 'IPC', 'Lock', 'LWLock', 'Timeout'],
]
const CLIENT = 'client backend'
/** Programs of Postgres itself, and of what is often added to it. */
const KINDS = [
  ...[CLIENT, 'parallel worker', 'autovacuum launcher', 'autovacuum worker', 'logical replication launcher'],
  ...['logical replication worker', 'background worker', 'background writer', 'checkpointer', 'archiver'],
  ...['startup', 'walreceiver', 'walsender', 'walwriter', 'walsummarizer', 'slotsync worker', 'io worker'],
  'pg_cron launcher',
]
/** What our own side of a connection says when there is no code. */
const SAID = /** @type {Record<string, string>} */ ({
  'timeout expired': 'no_answer',
  'Connection terminated unexpectedly': 'cut_off',
})

/** @typedef {{ state: unknown, waits: unknown, count: unknown, oldest: unknown, kind?: unknown }} Connections */

const A_SETTING = /^(?:\d{1,12}(?:\.\d{1,4})?[a-zA-Z]{0,3}|on|off)$/

/** @param {{ name: string, value: unknown }[]} rows */
export const settingsInWords = (rows) =>
  rows
    .filter(({ name }) => [VERSION, ...SETTINGS, ...PLANNING].includes(name))
    .map(({ name, value }) => `${name} ${A_SETTING.test(String(value)) ? value : '?'}`)
    .join(', ')

/** How many are in each state, and what they wait for. @param {Connections[]} rows */
export function connectionsInWords(rows) {
  const ages = rows.map(({ oldest }) => oldest).filter((oldest) => typeof oldest === 'number')
  const age = ages.length > 0 ? `oldest transaction ${number(Math.max(...ages))} s` : 'no transaction'
  const groups = rows.map(({ state, waits, count, kind = null }) => {
    const program = kind === null || kind === CLIENT ? null : known(KINDS, kind)
    // The state of what isn't ours is hidden from us.
    const how = state === null ? 'not shown' : known(STATES, state)
    const what = program === null ? how : `${program}${state === null ? '' : `: ${how}`}`
    return `${what}${waits === null ? '' : ` (${known(WAITS, waits)})`} ${number(count)}`
  })
  return `${age}; ${groups.join(', ') || 'nobody else'}`
}

/** Far more than the way to the database changes from one time to the next. */
const SLOW_MS = 200
/** For scripts/live-test.js, which counts these lines. */
export const TOO_BUSY = 'the database has too little processor just now'

/**
 * Whether a question that does nothing took much longer than the quickest one did, while others were working and waited
 * for nothing. Then what they lack is the processor. @param {number} longerMs @param {Connections[]} rows
 */
export const isTooBusy = (longerMs, rows) =>
  longerMs >= SLOW_MS && rows.some(({ state, waits }) => state === 'active' && waits === null)

/** Nobody but us asks anything, no transaction is open, and nobody is hidden from us. @param {Connections[]} rows */
export const isIdle = (rows) =>
  !rows.some(
    ({ state, kind, waits }) =>
      state === 'active' || String(state).startsWith('idle in') || (state ?? kind ?? waits) === null,
  )

/** The backend's own connections, as scripts/live-backend.js tells them. */
export function poolInWords(/** @type {string} */ line) {
  const { total, idle, waiting } = read(line)
  return `${number(total)} open, ${number(idle)} idle, ${number(waiting)} waiting`
}

/*
 * What follows is about single questions, so it is only for the notes that scripts/live-notes.js locks.
 */

/** What the backend is asking, or null when that is nothing. */
export function asksInWords(/** @type {string} */ line) {
  const { asks } = read(line)
  if (!Array.isArray(asks) || asks.length === 0) return null
  const asking = asks.map(
    ({ name, length, seconds, open }) =>
      `${named(name)} (${number(length)}) for ${tenths(seconds)} s` +
      (open === null ? '' : `, in a transaction of ${tenths(open)} s`),
  )
  return `asking ${asking.join('; ')}`
}

/** What one statement of the backend took in all, or null when the line is about something else. */
export function askedInWords(/** @type {string} */ line) {
  const { asked } = read(line)
  if (typeof asked !== 'object' || asked === null) return null
  const { name, length, times, seconds, longest, rows } = /** @type {Record<string, unknown>} */ (asked)
  const took = `${tenths(seconds)} s in all, longest ${tenths(longest)} s`
  return `${named(name)} (${number(length)}): ${number(times)} times, ${took}, ${number(rows)} rows`
}

/** What Postgres is working on. @param {{ id: unknown, seconds: unknown }[]} rows */
export const doingInWords = (rows) =>
  `doing ${rows.map(({ id, seconds }) => `${ended(id)} for ${tenths(seconds)} s`).join(', ')}`

/**
 * What Postgres itself spent on one statement. Its own number for it changes from one database to the next, so the name
 * stands beside that. @param {import('./live-costs.js').Cost & { name: string }} cost
 */
export const costInWords = ({ id, name, times, planned, ran, jit, rows, read: blocks }) =>
  `${ended(id)} ${named(name)}: ${number(times)} times, planned ${tenths(planned / 1000)} s, ` +
  `ran ${tenths(ran / 1000)} s, JIT ${tenths(jit / 1000)} s, ${number(rows)} rows, ${number(blocks)} blocks read`

/** @param {string} said what Linux says of its memory */
export function memoryInWords(said) {
  const of = (/** @type {string} */ what) =>
    Number(new RegExp(`^${what}: +(\\d+) kB$`, 'm').exec(said)?.[1] ?? NaN) / 1024
  const swap = `swap ${number(of('SwapTotal') - of('SwapFree'))} MB used of ${number(of('SwapTotal'))}`
  return `memory ${number(of('MemAvailable'))} MB free of ${number(of('MemTotal'))}, ${swap}`
}

/** A line may break off when the backend ends. @param {string} line @returns {Record<string, unknown>} */
function read(line) {
  try {
    return JSON.parse(line) ?? {}
  } catch {
    return {}
  }
}

/** Only the code, like 28P01 or ECONNREFUSED: the rest could name a place or a person. @param {unknown} error */
export function whyInWords(error) {
  const { code, message } = /** @type {{ code?: unknown, message?: unknown }} */ (error ?? {})
  if (typeof code === 'string' && /^\w{1,63}$/.test(code)) return code
  return (typeof message === 'string' && Object.hasOwn(SAID, message) && SAID[message]) || 'unknown'
}

const known = (/** @type {string[]} */ words, /** @type {unknown} */ word) =>
  typeof word === 'string' && words.includes(word) ? word : 'other'
const number = (/** @type {unknown} */ value) =>
  typeof value === 'number' && Number.isFinite(value) ? String(Math.round(value)) : '?'
const tenths = (/** @type {unknown} */ value) =>
  typeof value === 'number' && Number.isFinite(value) ? String(Math.round(value * 10) / 10) : '?'
const named = (/** @type {unknown} */ name) => (typeof name === 'string' && /^[0-9a-f]{10}$/.test(name) ? name : '?')
/** Long enough to tell one from another. */
const ended = (/** @type {unknown} */ id) =>
  typeof id === 'string' && /^-?\d{1,20}$/.test(id)
    ? `#${BigInt.asUintN(24, BigInt(id)).toString(16).padStart(6, '0')}`
    : '?'
