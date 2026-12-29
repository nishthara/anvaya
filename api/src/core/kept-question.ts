import type { DatabasePort } from '../integrations/ports'

/**
 * A long question that a function in the database asks, so that Postgres keeps its plan instead of planning it anew each
 * time. The rules stay here: `npm run kept-questions` writes the function into a migration, and a test compares the two.
 *
 * What a name means never changes, because the release before may still be asking. So after any change to the text, also
 * to a rule that it takes from elsewhere, the number at the end of the name goes up by one, in a new migration.
 *
 * Each connection holds its plans in memory. So only what is asked all the time belongs here.
 */
export interface KeptQuestion<Row> {
  name: string
  /** The type of $1, $2 and so on. */
  takes: readonly string[]
  sql: string
  ask: (db: DatabasePort, params: readonly unknown[]) => Promise<Row[]>
}

/** Its rows come back as JSON, so everything in them has to be something that JSON can hold as it is. */
export function keptQuestion<Row>(name: string, takes: readonly string[], sql: string): KeptQuestion<Row> {
  const given = takes.map((type, at) => `$${String(at + 1)}::${type}`).join(', ')
  const call = `select ${name}(${given}) as answer`
  const ask = async (db: DatabasePort, params: readonly unknown[]) => {
    const rows = await db.query<{ answer: Row }>(call, params)
    return rows.map(({ answer }) => answer)
  }
  return { name, takes, sql, ask }
}
