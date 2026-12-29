/**
 * How a live test says what the database was doing. Anybody can read that, so it is numbers and words from these lists,
 * whatever an answer holds.
 */
export const SETTINGS = ['shared_buffers', 'effective_cache_size', 'max_connections', 'statement_timeout']
const STATES = [
  ...['active', 'idle', 'idle in transaction', 'idle in transaction (aborted)'],
  ...['fastpath function call', 'disabled'],
]
const WAITS = [
  ...['Activity', 'BufferPin', 'Client', 'Extension', 'InjectionPoint', 'IO', 'IPC', 'Lock', 'LWLock', 'Timeout'],
]
/** What our own side of a connection says when there is no code. */
const SAID = /** @type {Record<string, string>} */ ({
  'timeout expired': 'no_answer',
  'Connection terminated unexpectedly': 'cut_off',
})

/** @typedef {{ state: unknown, waits: unknown, count: unknown, oldest: unknown }} Connections */

/** @param {{ name: string, value: unknown }[]} rows */
export const settingsInWords = (rows) =>
  rows
    .filter(({ name }) => SETTINGS.includes(name))
    .map(({ name, value }) => `${name} ${/^\d{1,12}[a-zA-Z]{0,3}$/.test(String(value)) ? value : '?'}`)
    .join(', ')

/** How many are in each state, and what they wait for. @param {Connections[]} rows */
export function connectionsInWords(rows) {
  const ages = rows.map(({ oldest }) => oldest).filter((oldest) => typeof oldest === 'number')
  const age = ages.length > 0 ? `oldest transaction ${number(Math.max(...ages))} s` : 'no transaction'
  const groups = rows.map(({ state, waits, count }) => {
    // The state of what isn't ours is hidden from us.
    const what = state === null ? 'not shown' : known(STATES, state)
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

/** The backend's own connections, as scripts/live-backend.js tells them. A line may break off when that ends. */
export function poolInWords(/** @type {string} */ line) {
  /** @type {Record<string, unknown> | null} */
  let counts = null
  try {
    counts = JSON.parse(line)
  } catch {
    // Then no number is known.
  }
  const { total, idle, waiting } = counts ?? {}
  return `${number(total)} open, ${number(idle)} idle, ${number(waiting)} waiting`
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
