import type { PersonId } from '@anvaya/shared'
import { expect, it } from 'vitest'
import { afterEach, endLinksTo, tellNew } from '../../api/src/access/sight'
import type { AiPorts, DatabasePort } from '../../api/src/integrations/ports'
import { createPaidAi, NoLongerAllowed } from '../../api/src/jobs/paid-ai'
import { patient } from '../../api/src/patient'

const failed = (code: string) => Object.assign(new Error('The database failed'), { code })

/** Fails with each of these, one after the other, and then answers. */
function failing(...codes: string[]) {
  let asked = 0
  const next = <T>(answer: T): Promise<T> => {
    const code = codes[asked]
    asked += 1
    return code === undefined ? Promise.resolve(answer) : Promise.reject(failed(code))
  }
  const db: DatabasePort = {
    query: () => next([]),
    transaction: async (work) => next(await work(db)),
  }
  return { db: patient(db), asked: () => asked }
}

it('asks again when somebody else held it for too long', async () => {
  const { db, asked } = failing('55P03', '55P03')
  expect(await db.query('select 1')).toEqual([])
  expect(asked()).toBe(3)
  const whole = failing('55P03')
  expect(await whole.db.transaction(() => Promise.resolve('kept'))).toBe('kept')
  expect(whole.asked()).toBe(2)
})

it('but not for ever, and never after any other mistake', async () => {
  const always = failing(...Array.from({ length: 20 }, () => '55P03'))
  await expect(always.db.query('select 1')).rejects.toMatchObject({ code: '55P03' })
  // Five seconds each, and what a stopped program holds is let go after thirty.
  expect(always.asked()).toBe(8)
  const { db, asked } = failing('57014')
  await expect(db.query('select 1')).rejects.toMatchObject({ code: '57014' })
  expect(asked()).toBe(1)
})

const SOMEBODY = '6f0c1c8e-2b7a-4c55-9d0e-1f2a3b4c5d6e' as PersonId

it('never does again what is saved already, and still ends the links that went with it', async () => {
  let saved = 0
  let ended = 0
  const plain: DatabasePort = {
    // Outside the transaction, only the second look for links asks. The first time, somebody else holds what it needs.
    query: () => {
      ended += 1
      return ended === 1 ? Promise.reject(failed('55P03')) : Promise.resolve([])
    },
    transaction: async (work) => {
      const done = await work({ ...plain, query: () => Promise.resolve([]) })
      saved += 1
      return done
    },
  }
  const later: ((db: DatabasePort) => Promise<void>)[] = []
  const db = afterEach(plain, {
    ring: () => undefined,
    move: (first) => {
      if (first) later.push(first)
    },
  })
  await patient(db).transaction((tx) => {
    endLinksTo(tx, [SOMEBODY], 'all')
    return Promise.resolve()
  })
  expect(saved).toBe(1)
  for (const first of later) await first(patient(plain))
  expect([later.length, ended]).toEqual([1, 2])
})

it('is no transaction, so nobody is told anything there', async () => {
  const plain: DatabasePort = { query: () => Promise.resolve([]), transaction: (work) => work({ ...plain }) }
  const db = patient(afterEach(plain, { ring: () => undefined, move: () => undefined }))
  await expect(tellNew(db, [SOMEBODY])).rejects.toThrow('only changes in a transaction')
})

it.each([
  ['they said no', () => Promise.resolve([]), NoLongerAllowed],
  ['nobody could say', () => Promise.reject(failed('55P03')), /The database failed/],
])('asks for the yes once more after waiting for the money, and gives it back when %s', async (_how, then, says) => {
  const said = [() => Promise.resolve([{}]), then]
  const paid: unknown[] = []
  const db: DatabasePort = {
    query: <Row>(sql: string, params: readonly unknown[] = []) => {
      if (sql.includes('from consent')) return (said.shift() ?? then)() as Promise<Row[]>
      if (sql.includes('spending')) paid.push(params.find((one) => typeof one === 'number'))
      return Promise.resolve([{}] as Row[])
    },
    transaction: (work) => work(db),
  }
  let asked = 0
  const spelling = { transliterate: () => Promise.resolve(String((asked += 1))) }
  const ai = { spelling, prices: { transliteratePerThousandCharacters: 1000 } } as unknown as AiPorts
  const its = createPaidAi(db, ai, { dailyLimitPaise: 100, dailySharePaise: 100 })({ pays: null, allows: SOMEBODY })
  await expect(its.transliterate({ text: 'பல்', from: 'ta-IN', to: 'en-IN' })).rejects.toThrow(says)
  expect(asked).toBe(0)
  expect(paid.at(-1)).toBe(-3)
})
