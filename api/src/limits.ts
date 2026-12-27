import type { DatabasePort } from './integrations/ports'

/** How long this connection waits for a lock, for one question, and for a program that stopped halfway. 0 is for ever. */
export async function limitsOf(db: Pick<DatabasePort, 'query'>): Promise<string> {
  const [now] = await db.query<{ limits: string }>(
    `select concat_ws(' ', current_setting('lock_timeout'), current_setting('statement_timeout'),
       current_setting('idle_in_transaction_session_timeout')) as limits`,
  )
  if (!now) throw new Error('The database said nothing')
  return now.limits
}
