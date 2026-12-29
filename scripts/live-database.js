import { writeSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import { clearTimeout, setInterval } from 'node:timers'
import pg from 'pg'
import { connectionsInWords, isTooBusy, SETTINGS, settingsInWords, TOO_BUSY, whyInWords } from './live-measures.js'

/**
 * Asks the database of the testing place again and again how it is, over one connection of its own. scripts/live-test.js
 * starts it, reads its lines, and ends it. A program of its own, so that nothing the database does can hold that up.
 */
const { DATABASE_URL = '', DATABASE_CA, MEASURE_EVERY_MS, MEASURE_LATE_MS } = process.env
const EVERY_MS = Number(MEASURE_EVERY_MS ?? 30_000)
/** Shorter than the time between two, so there is never more than one question. */
const LATE_MS = Number(MEASURE_LATE_MS ?? 20_000)
const GOODBYE_MS = 1000
const TO_US = 3

/** How many are in each state, but for this one. Never who they are or what they ask. */
const CONNECTIONS = `
  select state, wait_event_type as waits, count(*)::int as count,
         extract(epoch from clock_timestamp() - min(xact_start))::int as oldest
    from pg_stat_activity where pid <> pg_backend_pid()
   group by 1, 2 order by 1, 2`
const HOW_IT_IS_SET = `
  select name, current_setting(name) as value
    from unnest('{${SETTINGS.join(',')}}'::text[]) with ordinality as wanted (name, place) order by place`

const began = performance.now()
/** @type {pg.Client | null} */
let connection = null
let hasSettings = false
let isBusy = false
let quickestMs = Infinity

process.once('SIGTERM', leave)
process.once('SIGINT', leave)
await measure()
setInterval(measure, EVERY_MS)

async function measure() {
  if (isBusy) return
  isBusy = true
  const at = `${Math.round((performance.now() - began) / 1000)} s:`
  try {
    tell(`${at} ${await inTime(ask)}`)
  } catch (error) {
    tell(`${at} could not be measured (${whyInWords(error)})`)
    drop()
  }
  isBusy = false
}

async function ask() {
  const open = connection ?? newConnection()
  if (!connection) {
    connection = open
    await open.connect()
  }
  if (!hasSettings) {
    const { rows } = await open.query(HOW_IT_IS_SET)
    tell(settingsInWords(rows))
    hasSettings = true
  }
  const asked = performance.now()
  await open.query('select 1')
  const took = Math.round(performance.now() - asked)
  quickestMs = Math.min(quickestMs, took)
  const { rows } = await open.query(CONNECTIONS)
  const busy = isTooBusy(took - quickestMs, rows) ? `; ${TOO_BUSY}` : ''
  return `select 1 took ${took} ms; ${connectionsInWords(rows)}${busy}`
}

/** As the backend does: always encrypted, and what stands after the `?` can't switch that off. */
function newConnection() {
  const { hostname, port, username, password, pathname } = new URL(DATABASE_URL)
  const client = new pg.Client({
    host: hostname,
    port: Number(port || 5432),
    user: decodeURIComponent(username),
    password: decodeURIComponent(password),
    database: decodeURIComponent(pathname.slice(1)) || 'postgres',
    ssl: { rejectUnauthorized: true, ...(DATABASE_CA ? { ca: DATABASE_CA } : {}) },
    connectionTimeoutMillis: LATE_MS,
  })
  // It can drop at any moment. The next question notices.
  client.on('error', () => undefined)
  return client
}

/** @param {() => Promise<string>} work @returns {Promise<string>} */
function inTime(work) {
  return new Promise((resolve, reject) => {
    const late = setTimeout(() => reject(new Error('timeout expired')), LATE_MS)
    work()
      .then(resolve, reject)
      .finally(() => clearTimeout(late))
  })
}

function drop() {
  const old = connection
  connection = null
  void old?.end().catch(() => undefined)
}

/** Says goodbye to the database, but doesn't wait for an answer for long. */
function leave() {
  setTimeout(() => process.exit(), GOODBYE_MS)
  const gone = connection?.end() ?? Promise.resolve()
  void gone.catch(() => undefined).then(() => process.exit())
}

function tell(/** @type {string} */ line) {
  try {
    writeSync(TO_US, `${line}\n`)
  } catch {
    // Nobody reads this any more, because the live test itself was stopped.
    process.exit()
  }
}
