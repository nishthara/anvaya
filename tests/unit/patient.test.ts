import { expect, it } from 'vitest'
import type { DatabasePort } from '../../api/src/integrations/ports'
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
