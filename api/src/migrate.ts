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
      await refuseSlowLogin(database)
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

const JIT_OFF = 'alter role anvaya_app set jit = off;'

/** The migration can't always change the login, and somebody could change it later. Then stories take seconds to open. */
async function refuseSlowLogin(database: DatabasePort): Promise<void> {
  const wrong = await database.query(
    `select 1 from pg_roles where rolname = 'anvaya_app' and 'jit=off' <> all (coalesce(rolconfig, '{}'))
      and exists (select from building.migration where name = '0101_answer_at_once.sql')`,
  )
  if (wrong.length === 0) return
  throw new MigrationStopped(
    `The app's login would answer slowly. Run this in Supabase's SQL editor, and then start this again: ${JIT_OFF}`,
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
