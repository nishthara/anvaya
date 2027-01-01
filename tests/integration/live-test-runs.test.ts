import { spawn } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { isIPv4 } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { unlock } from '../../scripts/live-notes.js'
import { bringsNear } from '../support/far-away'
import { expectFitForAll, opensPlaces } from '../support/places'
import type { APlace } from '../support/places'
import { temporaryFolders } from '../support/temporary'

const SLOW = 240_000
const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const { PATH = '', HOME = '' } = process.env
const newFolder = temporaryFolders()
const open = opensPlaces()
const bringNear = bringsNear()

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})

/** No name, number or version in what anybody can read, and none of the words that stand beside them. */
function expectNoQuestion(said: string, noted: string): void {
  const names = noted.match(/\b[0-9a-f]{10}\b|#[0-9a-f]{6}\b/g) ?? []
  expect(names.length).toBeGreaterThan(0)
  const open = said.replace(/^locked .*$/gm, '')
  for (const name of names) expect(open).not.toContain(name)
  expect(open).not.toMatch(/asking|asked|doing|cost #|server_version/)
}

interface Ran {
  title: string
  status: string
  duration: number
}

/** The backend and the journeys as programs of their own, against made-up services. */
describe('a live test', () => {
  let place: APlace
  let near: Record<string, string>
  let forLater: string
  const running = new Set<ReturnType<typeof spawn>>()

  beforeAll(async () => {
    place = await open(new PGlite())
    near = await bringNear(place)
    const NOTES_KEY = join(await newFolder(), 'notes.pem')
    await writeFile(NOTES_KEY, publicKey)
    near = { ...near, NOTES_KEY }
    const env = { PATH, HOME, GITHUB_RUN_ID: 'one', ...place.settings, ...near }
    forLater = join(await newFolder(), 'env')
    // As the workflow does it. Only ordinary addresses do there.
    place.supabase.counts = (address) => (address.startsWith('2001:db8:') ? 'us' : address)
    const setUp = spawn(process.execPath, ['api/run-place.js', 'testing', 'set-up'], {
      cwd: ROOT,
      env: { ...env, GITHUB_ENV: forLater },
    })
    running.add(setUp)
    expect(await new Promise((resolve) => setUp.once('close', resolve))).toBe(0)
    running.delete(setUp)
  }, SLOW)
  afterAll(() => {
    for (const child of running) child.kill('SIGKILL')
  })

  function live(only: string, more: Record<string, string> = {}) {
    const often = { MEASURE_EVERY_MS: '1000' }
    const env = { PATH, HOME, GITHUB_RUN_ID: 'one', ...often, ...place.settings, ...near, ...more } as NodeJS.ProcessEnv
    const child = spawn(process.execPath, ['scripts/live-test.js', '-t', only], { cwd: ROOT, env })
    running.add(child)
    let said = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (text: Buffer) => (said += text.toString()))
    const ended = new Promise<number | null>((resolve) =>
      child.once('close', (code) => {
        running.delete(child)
        resolve(code)
      }),
    )
    return { child, ended, said: () => said }
  }

  it(
    'goes through a journey on real services, and says little',
    async () => {
      const from = new Set<string>()
      place.supabase.counts = (address) => {
        from.add(address)
        return address
      }
      const [name = '', value = ''] = (await readFile(forLater, 'utf8')).trim().split('=')
      expect([name, value]).toEqual(['JOURNEYS_FROM', 'ipv4'])
      const { ended, said } = live('Files of every kind|closes her account|closes a circle', { [name]: value })
      expect(await ended, said()).toBe(0)
      expect(from.size).toBeGreaterThan(1)
      for (const address of from) expect(isIPv4(address)).toBe(true)
      place.supabase.counts = 'each'
      expect(said()).toMatch(/Files of every kind/)
      expect(said()).toMatch(/Meera closes her account/)
      expect(said()).toMatch(/Arjun closes a circle for everybody/)
      expect(said()).toMatch(/3 went well, 0 did not/)
      // What the database waited for meanwhile, and the backend's own connections to it.
      expect(said()).toMatch(/^base {3}shared_buffers \d+\w*, .*statement_timeout \w+$/m)
      expect(said()).toMatch(/^base {3}\d+ s: select 1 took \d+ ms; (?:no|oldest) transaction/m)
      expect(said()).toMatch(/^pool {3}\d+ s: [1-5] open, \d+ idle, \d+ waiting$/m)
      // What the backend asked, by name only, and only for who has the key.
      const noted = unlock(said(), privateKey).join('\n')
      expect(noted).toMatch(/^asked {2}[0-9a-f]{10} \(\d+\): \d+ times, [\d.]+ s in all, longest [\d.]+ s, \d+ rows$/m)
      expect(noted).toMatch(/^base {3}server_version_num \d+$/m)
      expect(noted).not.toMatch(/\b(?:from|where|insert|update) /i)
      expectFitForAll(noted)
      expectNoQuestion(said(), noted)
      expect(place.pooler.open()).toBe(0)
      expectFitForAll(said())
      expect(place.supabase.asked.filter((one) => one === 'POST /admin/users').length).toBeGreaterThan(3)
      expect(place.r2.steps).toContain('put')
      // Only what a journey is about is closed in it. The rest is for the next step.
      expect(place.supabase.logins.length).toBeGreaterThan(3)
      expect((await place.run(['testing', 'empty'])).code).toBe(0)
      expect(await place.left()).toEqual({ rows: 0, logins: 0, files: 0 })
    },
    SLOW,
  )

  it(
    'the small one plays only one family, and leaves what the big one had no time for as it is',
    async () => {
      const LEFT_OUT = 'Appa’s story'
      await place.run(['testing', 'left-out'], { LEFT_OUT })
      const { ended, said } = live('Files of every kind', { WHICH: 'one family' })
      expect(await ended, said()).toBe(0)
      expect(said()).toMatch(/^well {3}One family does each important thing once/m)
      expect(said()).toMatch(/1 went well, 0 did not/)
      expectFitForAll(said())
      // Meera closed her account. Arjun and Nila are for the next step.
      expect(place.supabase.logins).toHaveLength(2)
      expect((await place.run(['testing', 'begin-with'])).said).toBe(LEFT_OUT)
      expect((await place.run(['testing', 'empty'])).code).toBe(0)
      expect(await place.left()).toEqual({ rows: 0, logins: 0, files: 0 })
    },
    SLOW,
  )

  it(
    'goes as well when nothing can be measured',
    async () => {
      const { ended, said } = live('Files of every kind', { MEASURE_LATE_MS: '0' })
      expect(await ended, said()).toBe(0)
      expect(said()).toMatch(/1 went well, 0 did not/)
      expect(said()).toMatch(/^base {3}\d+ s: could not be measured \(\w+\)$/m)
      expect((await place.run(['testing', 'empty'])).code).toBe(0)
    },
    SLOW,
  )

  it(
    'leaves things when it is stopped halfway, and the next step takes them away',
    async () => {
      const { child, ended, said } = live('Files of every kind')
      await vi.waitFor(
        () => {
          expect(place.supabase.logins.length, said()).toBeGreaterThan(3)
        },
        { timeout: 120_000, interval: 50 },
      )
      child.kill('SIGTERM')
      expect(await ended).not.toBe(0)
      expect((await place.left()).logins).toBeGreaterThan(0)
      expectFitForAll(said())
      // It had time to note what it had asked until then.
      const noted = unlock(said(), privateKey).join('\n')
      expect(noted).toMatch(/^asked {2}[0-9a-f]{10} /m)
      expectNoQuestion(said(), noted)
      // Its backend went with it, or it would go on making things.
      await vi.waitFor(() => {
        expect(place.pooler.open()).toBe(0)
      })
      // Whoever reads this knows what wasn't tried, and so does the next live test.
      expect(said()).toMatch(/^LEFT {3}Files of every kind/m)
      expect(said()).toContain('The next live test begins with those.')
      expect((await place.run(['testing', 'empty'])).code).toBe(0)
      expect(await place.left()).toEqual({ rows: 0, logins: 0, files: 0 })
      expect((await place.run(['testing', 'begin-with'])).said).toMatch(/^Files of every kind.*$/)
      expect((await place.run(['testing', 'set-up'], { RUN: 'the next' })).code).toBe(0)
      expect((await place.run(['testing', 'empty'], { RUN: 'the next' })).code).toBe(0)
    },
    SLOW,
  )

  it(
    'begins with what the one before had no time for',
    async () => {
      // In memory, as the live test runs them, but one after the other.
      const begun = async (JOURNEYS_FIRST: string) => {
        const file = join(await newFolder(), 'journeys.json')
        const options = ['--project', 'journeys', '--sequence.concurrent', '--reporter=json', `--outputFile=${file}`]
        const words = ['node_modules/vitest/vitest.mjs', 'run', ...options, '-t', 'opens a circle|closes her account']
        const child = spawn(process.execPath, words, {
          cwd: ROOT,
          env: { PATH, HOME, JOURNEYS_FIRST, JOURNEYS_TOGETHER: '1' },
        })
        running.add(child)
        await new Promise((resolve) => child.once('close', resolve))
        running.delete(child)
        const { testResults } = JSON.parse(await readFile(file, 'utf8')) as {
          testResults: { startTime: number; endTime: number; assertionResults: Ran[] }[]
        }
        const well = testResults
          .flatMap(({ assertionResults }) => assertionResults)
          .filter(({ status }) => status === 'passed')
        // Beside each other, they would take longer together than all of it did.
        const took = testResults.reduce((sum, { startTime, endTime }) => sum + endTime - startTime, 0)
        expect(well.reduce((sum, { duration }) => sum + duration, 0)).toBeLessThan(took + 50)
        return well.map(({ title }) => title.slice(0, 12))
      }
      expect(await begun('Something else')).toEqual(['Arjun opens ', 'Meera closes'])
      expect(await begun('nobody knows this\nMeera closes her account (11.3, 19.6)')).toEqual([
        'Meera closes',
        'Arjun opens ',
      ])
    },
    SLOW,
  )

  it(
    'starts nothing anywhere but in the testing place',
    async () => {
      for (const [name, value] of [
        ['PLACE', 'production'],
        ['R2_BUCKET', 'anvaya'],
        ['AI', 'sarvam'],
        ['SARVAM_API_KEY', 'made-up'],
      ] as const) {
        const queries = place.pooler.queries.length
        const { ended, said } = live('Files of every kind', { [name]: value })
        expect(await ended).toBe(1)
        expect(said()).toContain(name)
        expect(place.pooler.queries.length).toBe(queries)
      }
    },
    SLOW,
  )
})
