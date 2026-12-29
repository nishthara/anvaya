import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { startsPoolers } from '../support/pooler'
import type { Pooler } from '../support/pooler'
import { expectFitForAll } from '../support/places'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })
const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const SOON = { timeout: 20_000, interval: 50 }
const { PATH = '', HOME = '' } = process.env
const startPooler = startsPoolers()
const running = new Set<ReturnType<typeof spawn>>()
let pooler: Pooler
beforeAll(async () => {
  pooler = await startPooler(new PGlite())
})
afterAll(() => {
  for (const child of running) child.kill('SIGKILL')
})

/** The program that asks the database, as a live test starts it. */
function measures(settings: Record<string, string> = {}) {
  const env = {
    ...{ PATH, HOME, DATABASE_URL: pooler.url(), DATABASE_CA: pooler.certificate },
    ...{ MEASURE_EVERY_MS: '200', MEASURE_LATE_MS: '1500', ...settings },
  }
  const child = spawn(process.execPath, ['scripts/live-database.js'], {
    cwd: ROOT,
    env: env,
    stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
  })
  running.add(child)
  const [lines, spilled]: [string[], string[]] = [[], []]
  createInterface({ input: child.stdio[3] as Readable }).on('line', (line) => lines.push(line))
  for (const stream of [child.stdout, child.stderr]) stream?.on('data', (text) => spilled.push(String(text)))
  const ended = new Promise<void>((resolve) =>
    child.once('close', () => {
      resolve()
    }),
  )
  const stop = async () => {
    const at = Date.now()
    child.kill('SIGTERM')
    await ended
    return Date.now() - at
  }
  return { lines, spilled, stop }
}

it('says the settings once, and then again and again how things are, over one connection', async () => {
  const { lines, spilled, stop } = measures()
  await vi.waitFor(() => {
    expect(lines.length).toBeGreaterThan(4)
  }, SOON)
  expect(pooler.open()).toBe(1)
  expect(await stop()).toBeLessThan(5000)
  await vi.waitFor(() => {
    expect(pooler.open()).toBe(0)
  })
  const [first, ...others] = lines
  expect(first).toMatch(
    /^shared_buffers \d+\w*, effective_cache_size \d+\w*, max_connections \d+, statement_timeout \w+$/,
  )
  for (const line of others) expect(line).toMatch(/^\d+ s: select 1 took \d+ ms; (?:no|oldest) transaction/)
  expectFitForAll(lines.join('\n'))
  expect(spilled).toEqual([])
})

it('says in one line that it could not measure, and tries again', async () => {
  const { lines, stop } = measures()
  await vi.waitFor(() => {
    expect(lines.length).toBeGreaterThan(2)
  }, SOON)
  pooler.breakOn('select 1')
  await vi.waitFor(() => {
    expect(lines.join('\n')).toMatch(/could not be measured \(\w+\)\n\d+ s: select 1 took/)
  }, SOON)
  await stop()
  expect(lines.filter((line) => line.includes('could not'))).toHaveLength(1)
  expectFitForAll(lines.join('\n'))
})

it('says so when nobody answers, and ends at once when it is asked to', async () => {
  // Takes every call and never says a word.
  const silent = createServer(() => undefined)
  await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve))
  const { port } = silent.address() as AddressInfo
  const { lines, stop } = measures({ DATABASE_URL: `postgresql://raman:mangoes@localhost:${String(port)}/postgres` })
  await vi.waitFor(() => {
    expect(lines.length).toBeGreaterThan(0)
  }, SOON)
  expect(await stop()).toBeLessThan(5000)
  silent.close()
  for (const line of lines) expect(line).toMatch(/^\d+ s: could not be measured \(no_answer\)$/)
})

it('ends well, with the reason, when there is no address at all', async () => {
  const { lines, spilled, stop } = measures({ DATABASE_URL: 'mangoes' })
  await vi.waitFor(() => {
    expect(lines.length).toBeGreaterThan(0)
  }, SOON)
  await stop()
  expect(lines[0]).toMatch(/^\d+ s: could not be measured \(\w+\)$/)
  expect(lines.join('\n') + spilled.join('')).not.toContain('mangoes')
})
