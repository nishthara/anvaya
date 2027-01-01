import { writeSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import { clearTimeout, setInterval } from 'node:timers'
import pg from 'pg'
import { costsSince, countFromNow } from './live-costs.js'
import {
  connectionsInWords,
  isTooBusy,
  PLANNING,
  SETTINGS,
  settingsInWords,
  TOO_BUSY,
  VERSION,
} from './live-measures.js'
import { costInWords, doingInWords, isIdle, memoryInWords, whyInWords } from './live-measures.js'

/**
 * Asks the database of the testing place again and again how it is, over one connection of its own. scripts/live-test.js
 * starts it, reads its lines, and ends it. A program of its own, so that nothing the database does can hold that up.
 */
const { DATABASE_URL = '', DATABASE_CA, MEASURE_EVERY_MS, MEASURE_LATE_MS } = process.env
const EVERY_MS = Number(MEASURE_EVERY_MS ?? 30_000)
/** Shorter than the time between two, so there is never more than one question. */
const LATE_MS = Number(MEASURE_LATE_MS ?? 20_000)
const GOODBYE_MS = 1000
/** For what each statement took. Less than scripts/live-test.js waits for this to end. */
const LAST_MS = 7000
const TO_US = 3
/** What is only for the notes that scripts/live-test.js locks begins with this. */
const LOCKED = '! '

/** How many are in each state, but for this one, and the number of each statement at work. Never who, or what it says. */
const CONNECTIONS = `
  select state, wait_event_type as waits, backend_type as kind, count(*)::int as count,
         extract(epoch from clock_timestamp() - min(xact_start))::int as oldest,
         json_agg(json_build_object('id', query_id::text, 'seconds', extract(epoch from clock_timestamp() - query_start)))
           filter (where state = 'active') as doing
    from pg_stat_activity where pid <> pg_backend_pid()
   group by 1, 2, 3 order by 1, 2, 3`
const HOW_IT_IS_SET = `
  select name, current_setting(name, true) as value
    from unnest($1::text[]) with ordinality as wanted (name, place) order by place`
/** In looks, so that it costs next to nothing. */
const A_SUM_EVERY = 4
/** The same work each time. When it takes longer while nobody else asks anything, that isn't because of us. */
const A_SUM = `select count(md5(n::text)) from generate_series(1, 20000) as n`
/** Few may read this. */
const MEMORY = `select pg_read_file('/proc/meminfo') as said`

const began = performance.now()
/** @type {pg.Client | null} */
let connection = null
let hasSettings = false
let isBusy = false
let quickestMs = Infinity
/** What Postgres had counted when this began. @type {Awaited<ReturnType<typeof countFromNow>>} */
let counts = null
/** The statements that were at work when we looked. @type {Set<string>} */
const seen = new Set()
let mayReadMemory = true
let isLeaving = false
let looksSinceSum = A_SUM_EVERY + 1

process.once('SIGTERM', leave)
process.once('SIGINT', leave)
await measure()
setInterval(measure, EVERY_MS)

async function measure() {
  if (isBusy || isLeaving) return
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
    for (const names of [SETTINGS, PLANNING]) tell(settingsInWords((await open.query(HOW_IT_IS_SET, [names])).rows))
    note(settingsInWords((await open.query(HOW_IT_IS_SET, [[VERSION]])).rows))
    hasSettings = true
    await beginCounting(open)
  }
  const asked = performance.now()
  await open.query('select 1')
  const took = Math.round(performance.now() - asked)
  quickestMs = Math.min(quickestMs, took)
  const { rows } = await open.query(CONNECTIONS)
  const busy = isTooBusy(took - quickestMs, rows) ? `; ${TOO_BUSY}` : ''
  const doing = rows.flatMap((row) => row.doing ?? [])
  for (const { id } of doing) if (id) seen.add(id)
  if (doing.length > 0) note(`${Math.round((asked - began) / 1000)} s: ${doingInWords(doing)}`)
  const more = `${await sum(open, took, isIdle(rows))}${await memory(open)}`
  return `select 1 took ${took} ms; ${connectionsInWords(rows)}${more}${busy}`
}

/** @param {pg.Client} open @param {number} wayMs @param {boolean} isAlone */
async function sum(open, wayMs, isAlone) {
  looksSinceSum += 1
  if (!isAlone || looksSinceSum < A_SUM_EVERY) return ''
  looksSinceSum = 0
  const asked = performance.now()
  await open.query(A_SUM)
  return `; a sum took ${Math.max(0, Math.round(performance.now() - asked) - wayMs)} ms more`
}

/** @param {pg.Client} open */
async function memory(open) {
  if (!mayReadMemory) return ''
  try {
    return `; ${memoryInWords((await open.query(MEMORY)).rows[0].said)}`
  } catch (error) {
    mayReadMemory = false
    tell(`its memory can't be read (${whyInWords(error)})`)
    return ''
  }
}

/** @param {pg.Client} open */
async function beginCounting(open) {
  try {
    counts = await countFromNow(open)
    if (!counts) tell('what each statement costs is not counted there')
    else if (!counts.hasAll) tell('what other logins ask is not shown to us')
  } catch (error) {
    tell(`what each statement costs can't be read (${whyInWords(error)})`)
  }
}

async function tellCosts() {
  if (!connection || !counts) return
  try {
    for (const cost of await costsSince(connection, counts, seen)) note(`cost ${costInWords(cost)}`)
  } catch (error) {
    tell(`what each statement cost can't be read (${whyInWords(error)})`)
  }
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

/** Says what each statement cost, and goodbye to the database, but doesn't wait for an answer for long. */
async function leave() {
  if (isLeaving) return
  isLeaving = true
  const late = setTimeout(() => process.exit(), LAST_MS)
  await tellCosts()
  clearTimeout(late)
  setTimeout(() => process.exit(), GOODBYE_MS)
  const gone = connection?.end() ?? Promise.resolve()
  void gone.catch(() => undefined).then(() => process.exit())
}

function note(/** @type {string} */ line) {
  tell(LOCKED + line)
}

function tell(/** @type {string} */ line) {
  try {
    writeSync(TO_US, `${line}\n`)
  } catch {
    // Nobody reads this any more, because the live test itself was stopped.
    process.exit()
  }
}
