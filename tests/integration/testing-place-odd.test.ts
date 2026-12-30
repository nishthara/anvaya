import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { forgetMark, leavesThings, opensPlaces } from '../support/places'
import type { APlace } from '../support/places'

const SLOW = 90_000
const NOTHING = { rows: 0, logins: 0, files: 0 }
const SET_UP = ['testing', 'set-up']
const EMPTY = ['testing', 'empty']
const open = opensPlaces()

describe('the place for testing', () => {
  const db = new PGlite()
  let place: APlace

  beforeEach(async () => {
    place = await open(db)
    await forgetMark(db)
    expect((await place.run(SET_UP)).code).toBe(0)
    await leavesThings(place)
  }, SLOW)

  it(
    'a login without an email, a table of their own, and records that nobody may delete one by one',
    async () => {
      place.supabase.logins.push({ id: crypto.randomUUID(), email: undefined as never, password: '' })
      const notes = `"somebody's ""notes"""`
      await db.exec(`create table ${notes} (id int);
        insert into ${notes} values (1);
        create table odd_record (id int);
        insert into odd_record values (1);
        create function odd() returns trigger language plpgsql as $$ begin raise exception 'raman'; end $$;
        create trigger stays before update or delete on odd_record for each row execute function odd()`)
      try {
        const { code, said } = await place.run(EMPTY)
        expect(code, said).toBe(0)
        expect(await place.left()).toEqual(NOTHING)
      } finally {
        await db.exec(`drop table ${notes}, odd_record; drop function odd`)
      }
    },
    SLOW,
  )

  it(
    'and a login that stays there is no reason to go on asking for ever',
    async () => {
      const asked = place.supabase.asked.length
      // Every request is told the same, also those that remove somebody.
      const users = [{ id: crypto.randomUUID(), email: 'raman@example.com' }]
      place.supabase.answer = () => {
        if (place.supabase.asked.length > asked + 50) return new Response(null, { status: 500 })
        return Response.json({ users })
      }
      const { code, said } = await place.run(EMPTY)
      expect(code).toBe(1)
      expect(said).toMatch(/logins +1/)
      expect(place.supabase.asked.length - asked).toBeLessThan(20)
    },
    SLOW,
  )

  it(
    'the small live tests are counted by themselves, ten in a day, and use up none of the big ones',
    async () => {
      expect((await place.run(EMPTY)).code).toBe(0)
      const began = async (kind: string, more = {}) => {
        for (let runs = 0; ; runs += 1) {
          const RUN = `${kind}-${String(runs)}`
          const { code, said } = await place.run(SET_UP, { RUN, ...more })
          if (code !== 0) return `${String(runs)}: ${said}`
          await place.run(EMPTY, { RUN })
        }
      }
      expect(await began('small', { WHICH: 'one family' })).toMatch(/^10: [^]*There were 10 live tests today/)
      // The first one is from before.
      expect(await began('big')).toMatch(/^3: [^]*There were 4 live tests today/)
    },
    SLOW,
  )

  describe('after something went wrong', () => {
    it(
      'says how many logins stay, in numbers only, and keeps none of the others for them',
      async () => {
        const [raman] = place.supabase.logins
        if (!raman) throw new Error('Nobody is there')
        // Their login can't go, however often it is asked.
        const { send } = place.supabase
        let asked = 0
        place.supabase.send = (input, init) => {
          const { method, url } = new Request(input, init)
          if (method !== 'DELETE' || !url.endsWith(raman.id)) return send(input, init)
          asked += 1
          return Promise.resolve(new Response('raman@example.com', { status: 500 }))
        }
        const { code, said } = await place.run(EMPTY)
        expect(code).toBe(1)
        expect(said).toMatch(/logins \(1 left, \w+\)/)
        expect(asked).toBeGreaterThan(2)
        expect(place.supabase.logins).toEqual([raman])
        expect(await place.left()).toMatchObject({ rows: 0, files: 0 })
        place.supabase.send = send
        expect((await place.run(EMPTY)).code).toBe(0)
        expect(await place.left()).toEqual(NOTHING)
      },
      SLOW,
    )

    it(
      'is emptied by the next run when a clean-up stopped halfway',
      async () => {
        place.r2.answers.set('remove', () => new Response(null, { status: 503 }))
        const half = await place.run(EMPTY)
        expect(half.code).toBe(1)
        expect(half.said).toMatch(/files/)
        expect(await place.left()).toMatchObject({ rows: 0, logins: 0 })
        place.r2.answers.clear()
        expect((await place.run(SET_UP, { RUN: 'two' })).code).toBe(0)
        expect(await place.left()).toEqual(NOTHING)
      },
      SLOW,
    )

    it(
      'says so when something is still there at the end',
      async () => {
        // Says that it is gone, and it isn't.
        place.r2.answers.set('remove', () => new Response(null, { status: 204 }))
        const { code, said } = await place.run(EMPTY)
        expect(code).toBe(1)
        expect(said).toMatch(/files +3/)
        expect(said).not.toContain('Nothing is left')
      },
      SLOW,
    )

    it(
      'is emptied as far as it goes when the sign-in service is down',
      async () => {
        place.supabase.answer = () => new Response('raman@example.com', { status: 500 })
        expect((await place.run(EMPTY)).code).toBe(1)
        place.supabase.answer = null
        expect((await place.run(EMPTY)).code).toBe(0)
        expect(await place.left()).toEqual(NOTHING)
      },
      SLOW,
    )
  })
})
