import { write } from 'node:fs'
import process from 'node:process'
import { setInterval } from 'node:timers'

/**
 * The backend as scripts/live-test.js starts it: as on any machine of ours, and it also counts its own connections to
 * the database. The app knows nothing of that, so there is nothing that a visitor could ask for.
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
  const tell = () => {
    for (const { totalCount: total, idleCount: idle, waitingCount: waiting } of pools)
      write(TO_US, `${JSON.stringify({ total, idle, waiting })}\n`, () => undefined)
  }
  setInterval(tell, EVERY_MS).unref()
}
