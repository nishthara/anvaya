import { randomUUID } from 'node:crypto'
import { beforeEach, expect, it } from 'vitest'
import { createSafetyMoney } from '../../api/src/core/safety/money'
import { realDatabase } from './support/database'

const database = realDatabase()
beforeEach(() => database().pool.query('truncate safety_spending'))
const limits = { safetyDailyLimitPaise: 1e8, safetyPersonDailyPaise: 1e8 }

it.each([1, 3])(
  'looks that are paid and corrected at the same moment all go well: %i people',
  async (people) => {
    const money = createSafetyMoney(database().port, limits)
    const all = Array.from({ length: people }, () => randomUUID())
    const wrong: string[] = []
    let done = 0
    const looks = async (who: string) => {
      for (let i = 0; i < 60; i += 1) {
        try {
          await money.pay(who, { paise: 5, isForWords: false }, () => Promise.resolve())
          await money.correct(who, 3)
          done += 1
        } catch (error) {
          wrong.push(`${String((error as { code?: string }).code)} ${(error as Error).message}`)
        }
      }
    }
    await Promise.all(all.flatMap((who) => [looks(who), looks(who), looks(who)]))
    expect({ wrong: [...new Set(wrong)], times: wrong.length, done }).toEqual({
      wrong: [],
      times: 0,
      done: people * 180,
    })
  },
  120_000,
)
