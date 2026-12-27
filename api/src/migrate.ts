import { migrationsIn } from './choose-providers'
import { WrongSetting } from './choices'
import type { Settings } from './choices'
import { connectDatabase } from './connect-live'
import { MigrationStopped, migrate } from './integrations/migrations'
import type { InTransaction } from './integrations/migrations'
import type { DatabasePort } from './integrations/ports'
import { DatabaseFailed } from './integrations/supabase'

/** Brings the live database up to date. Says nothing private, because anybody can read our logs. The exit code. */
export async function migrateLive(settings: Settings, print: (text: string) => void): Promise<number> {
  try {
    const { database, close } = connectDatabase(settings, (notice) => {
      print(`A migration says: ${notice}`)
    })
    try {
      await migrate(through(database), migrationsIn(settings), (name) => {
        print(`Ran ${name}`)
      })
      await refuseWrongLogin(database)
      print('The database is up to date.')
    } finally {
      await close()
    }
    return 0
  } catch (error) {
    print(whyNot(error))
    return 1
  }
}

/** What the app's login has to have, and the migration that gives it that. */
const LOGIN = [
  ['jit', 'off', '0101_answer_at_once.sql'],
  ['lock_timeout', '5s', '0280_limits_on_waiting.sql'],
  ['statement_timeout', '20s', '0280_limits_on_waiting.sql'],
  ['idle_in_transaction_session_timeout', '30s', '0280_limits_on_waiting.sql'],
] as const

/**
 * A migration can't always change the login, and somebody could change it later. Then stories take seconds to open, or
 * whoever waits for somebody else waits without an end.
 */
async function refuseWrongLogin(database: DatabasePort): Promise<void> {
  const wrong = await database.query<{ sql: string }>(
    `select format('alter role anvaya_app set %s = %L;', name, value) as sql
       from pg_roles, unnest($1::text[], $2::text[], $3::text[]) with ordinality as wanted (name, value, file, place)
      where rolname = 'anvaya_app' and name || '=' || value <> all (coalesce(rolconfig, '{}'))
        and file in (select migration.name from building.migration) order by place`,
    [0, 1, 2].map((part) => LOGIN.map((setting) => setting[part])),
  )
  if (wrong.length === 0) return
  throw new MigrationStopped(
    `The app's login would answer slowly, or wait too long. Run this in Supabase's SQL editor, and then start this again:\n${wrong.map(({ sql }) => sql).join('\n')}`,
  )
}

const through =
  (database: DatabasePort): InTransaction =>
  (work) =>
    database.transaction((tx) => work((sql, params) => tx.query(sql, params)))

function whyNot(error: unknown): string {
  if (error instanceof WrongSetting) return error.briefly
  if (error instanceof MigrationStopped || error instanceof DatabaseFailed) return error.message
  return 'The migrations could not run.'
}
