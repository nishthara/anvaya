import { spawn } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { unlock } from './live-notes.js'
import { nameOf } from './live-statements.js'

/**
 * Opens what a live test noted about single questions, and says which statements of ours those are. Only who has the
 * owners' key can do that. All journeys run here in memory for it, which takes a few minutes.
 *
 *   npm run which-statement -- log.txt key.pem              how each of them begins
 *   npm run which-statement -- log.txt key.pem 1a2b3c4d5e   one of them, whole
 */
const BEGINNING = 400
const [log, key, ...wanted] = process.argv.slice(2)
if (!log || !key) stop('Say the file with the log, and the file with the key that opens its notes.')
const notes = await open(log, key)
const names = new Set(wanted.length > 0 ? wanted : notes.join('\n').match(/\b[0-9a-f]{10}\b/g))
if (wanted.length === 0) process.stdout.write(`${notes.join('\n')}\n\n`)
const texts = await statements()
for (const name of names) {
  const text = texts.get(name)?.trim().replace(/\s+/g, ' ') ?? 'no journey in memory asks that'
  process.stdout.write(`${name}: ${wanted.length > 0 ? text : text.slice(0, BEGINNING)}\n\n`)
}

/** @param {string} log @param {string} key */
async function open(log, key) {
  try {
    return unlock(await readFile(log, 'utf8'), await readFile(key, 'utf8'))
  } catch {
    return stop('That key doesn’t open any notes in that log.')
  }
}

/** Every statement that the journeys ask, by its name. */
async function statements() {
  const folder = await mkdtemp(join(tmpdir(), 'anvaya-statements-'))
  const words = ['node_modules/vitest/vitest.mjs', 'run', '--project', 'journeys', '--reporter=dot']
  const journeys = spawn(process.execPath, words, {
    cwd: join(import.meta.dirname, '..'),
    env: { ...process.env, JOURNEYS_STATEMENTS: folder },
    stdio: 'ignore',
  })
  await new Promise((resolve) => journeys.once('close', resolve))
  /** @type {Map<string, string>} */
  const texts = new Map()
  for (const file of await readdir(folder))
    for (const text of JSON.parse(await readFile(join(folder, file), 'utf8'))) texts.set(nameOf(text), text)
  await rm(folder, { recursive: true })
  return texts
}

/** @param {string} why @returns {never} */
function stop(why) {
  process.stderr.write(`${why}\n`)
  process.exit(1)
}
