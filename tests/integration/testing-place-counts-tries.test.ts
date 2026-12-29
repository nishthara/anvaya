import { PGlite } from '@electric-sql/pglite'
import { expect, it, vi } from 'vitest'
import { opensPlaces } from '../support/places'
import type { APlace } from '../support/places'

vi.setConfig({ testTimeout: 90_000 })

const open = opensPlaces()
const SET_UP = ['testing', 'set-up']
const TRIES = 'POST /token?grant_type=password'
const isExample = (address: string) => address.startsWith('2001:db8:')
const isOld = (address: string) => address.includes('.')
const NOTHING_TOUCHED = 'Nothing was touched, and this was no live test.'

async function setUp(how: Partial<APlace['supabase']>, more = {}) {
  const db = new PGlite()
  const place = await open(db)
  Object.assign(place.supabase, how)
  const run = await place.run(SET_UP, more)
  const marked = await db.query(`select 1 from pg_tables where schemaname = 'building'`)
  const tries = place.supabase.asked.filter((one) => one === TRIES).length
  return { ...run, place, tries, isMarked: marked.rows.length > 0 }
}

const SLOWLY =
  "::warning title=This run goes slowly::It waits before each password. Owners: see 'This run goes slowly' in docs/GOING_LIVE.md."

it('goes on slowly when no kind of address does, and only says that', async () => {
  const { code, said, isMarked, tries, kept, place } = await setUp({ counts: 'together' })
  expect(code, said).toBe(0)
  expect(said.split('\n').filter((line) => /address|warning|password|Supabase/i.test(line))).toEqual([SLOWLY])
  expect([isMarked, kept]).toEqual([true, { JOURNEYS_FROM: 'slowly' }])
  expect(tries).toBeLessThan(150)
  expect(place.supabase.logins).toEqual([])
})

it.each([
  ['any', (address: string) => address, 'examples', 'example'],
  ['any that is no example', (address: string) => (isExample(address) ? 'us' : address), 'ipv4', 'ordinary IPv4'],
  ['only IPv4', (address: string) => (isOld(address) ? address : 'us'), 'ipv4', 'ordinary IPv4'],
  [
    'only ordinary IPv6',
    (address: string) => (isExample(address) || isOld(address) ? 'us' : address),
    'ipv6',
    'ordinary IPv6',
  ],
])('has the journeys use a kind of address that does: %s', async (_what, counts, from, name) => {
  const { code, said, kept, tries } = await setUp({ counts })
  expect(code, said).toBe(0)
  expect(said.split('\n').filter((line) => /address|warning|password|Supabase/i.test(line))).toEqual([
    `The journeys use ${name} addresses.`,
  ])
  expect(kept).toEqual({ JOURNEYS_FROM: from })
  expect(tries).toBeLessThan(150)
})

it.each(['eyJhbGciOiJIUzI1NiJ9.mango', 'sb_publishable_mango', ' sb_secre'])(
  'asks nobody with a key of another kind, and never shows it',
  async (SUPABASE_SECRET_KEY) => {
    const { code, said, isMarked, place } = await setUp({}, { SUPABASE_SECRET_KEY })
    expect(code).toBe(1)
    expect(said).toMatch(/^SUPABASE_SECRET_KEY doesn't start with sb_secret_\./)
    expect(said).toContain(NOTHING_TOUCHED)
    expect(said).not.toMatch(/mango|eyJ/)
    expect([isMarked, place.supabase.asked]).toEqual([false, []])
  },
)

it('goes on when no number of tries is too many there', async () => {
  const { code, said, kept } = await setUp({})
  expect(code, said).toBe(0)
  expect(kept).toEqual({ JOURNEYS_FROM: 'examples' })
})
