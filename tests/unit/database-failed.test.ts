import { expect, it } from 'vitest'
import { DatabaseFailed } from '../../api/src/integrations/supabase'

/** A live test prints only these words, so without them nobody can tell a full pool from a lost connection. */
it.each([
  ['timeout exceeded when trying to connect', 'none_free'],
  ['Connection terminated due to connection timeout', 'no_answer'],
  ['Connection terminated unexpectedly', 'cut_off'],
  ['Appa told a story', 'unknown'],
  ['constructor', 'unknown'],
])('says what kind of failure has no code: %s', (message, kind) => {
  expect(new DatabaseFailed(new Error(message)).message).toBe(`The database failed (${kind})`)
})

it('keeps the code of Postgres, whatever else it says', () => {
  const error = Object.assign(new Error('Connection terminated unexpectedly'), { code: '57P01' })
  expect(new DatabaseFailed(error).code).toBe('57P01')
})
