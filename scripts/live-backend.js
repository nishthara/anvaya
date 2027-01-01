import { write, writeSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import { setInterval } from 'node:timers'
import { createTally } from './live-statements.js'

/**
 * The backend as scripts/live-test.js starts it: as on any machine of ours, and it also counts its own connections to
 * the database, and how long each statement takes, which costs the database nothing. The app knows nothing of that, so there is nothing that a visitor could ask for.
 */
const EVERY_MS = Number(process.env.MEASURE_EVERY_MS ?? 30_000)
const TO_US = 3

try {
  await countConnections()
} catch {
  // Then nobody counts, and the backend starts all the same.
}
await import('../api/run-local.js')

async function countConnections() {
  const { default: pg } = await import('pg')
  /** @type {Set<import('pg').Pool>} */
  const pools = new Set()
  const connect = pg.Pool.prototype.connect
  // Every question goes through this, so whoever is asked here is a pool in use.
  pg.Pool.prototype.connect = function (/** @type {any[]} */ ...words) {
    pools.add(this)
    return Reflect.apply(connect, this, words)
  }
  const tally = createTally(() => performance.now())
  listenTo(pg.Client, tally)
  const tell = () => {
    const asks = tally.now()
    for (const { totalCount: total, idleCount: idle, waitingCount: waiting } of pools)
      write(TO_US, `${JSON.stringify({ total, idle, waiting, asks })}\n`, () => undefined)
  }
  setInterval(tell, EVERY_MS).unref()
  process.once('exit', () => {
    try {
      for (const asked of tally.most()) writeSync(TO_US, `${JSON.stringify({ asked })}\n`)
    } catch {
      // Nobody reads this any more.
    }
  })
}

/** Every statement goes through this, also the pool's own. @param {typeof import('pg').Client} kind @param {ReturnType<typeof createTally>} tally */
function listenTo(kind, tally) {
  const query = kind.prototype.query
  kind.prototype.query = function (/** @type {any[]} */ ...words) {
    const text = typeof words[0] === 'string' ? words[0] : words[0]?.text
    if (typeof text !== 'string') return Reflect.apply(query, this, words)
    const done = tally.begin(this, text)
    const last = words.at(-1)
    if (typeof last === 'function') {
      words[words.length - 1] = (
        /** @type {unknown} */ error,
        /** @type {{ rowCount?: number } | undefined} */ answer,
      ) => {
        done(answer?.rowCount)
        return last(error, answer)
      }
      return Reflect.apply(query, this, words)
    }
    const answer = Reflect.apply(query, this, words)
    answer?.then?.(
      (/** @type {{ rowCount?: number }} */ { rowCount }) => done(rowCount),
      () => done(),
    )
    return answer
  }
}
