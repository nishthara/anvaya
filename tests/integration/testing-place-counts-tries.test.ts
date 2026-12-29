import { PGlite } from '@electric-sql/pglite'
import { expect, it, vi } from 'vitest'
import { opensPlaces } from '../support/places'

vi.setConfig({ testTimeout: 90_000 })

const open = opensPlaces()
const SET_UP = ['testing', 'set-up']
const TRIES = 'POST /token?grant_type=password'

it('says at once when Supabase counts everybody’s passwords together, and that is no run of the day', async () => {
  const db = new PGlite()
  const place = await open(db)
  place.supabase.counts = 'together'
  const { code, said } = await place.run(SET_UP)
  expect(code, said).toBe(1)
  expect(said).toMatch(/^Supabase counts .*IP address forwarding.*$/)
  expect((await db.query(`select 1 from pg_tables where schemaname = 'building'`)).rows).toEqual([])

  // Switched on, it goes on at once. A few are too many for one address, and none for the next.
  place.supabase.counts = 'each'
  const again = await place.run(SET_UP)
  expect(again.code, again.said).toBe(0)
  expect(again.said).not.toContain('forwarding')
  expect(place.supabase.asked.filter((one) => one === TRIES).length).toBeLessThan(150)
  expect(place.supabase.logins).toEqual([])
})

it('goes on when no number of tries is too many there', async () => {
  const place = await open(new PGlite())
  const { code, said } = await place.run(SET_UP)
  expect(code, said).toBe(0)
})
