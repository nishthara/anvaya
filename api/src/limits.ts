import type { DatabasePort } from './integrations/ports'

/** How long the app's login waits for a lock, for one question, and for a program that stopped halfway: see 0280. */
export const LIMITS = {
  lock_timeout: '5s',
  statement_timeout: '20s',
  idle_in_transaction_session_timeout: '30s',
} as const

/** Whether this connection has them. Without them, whoever waits for somebody else waits without an end. */
export async function hasLimits(db: Pick<DatabasePort, 'query'>): Promise<boolean> {
  const wrong = await db.query(
    'select 1 from unnest($1::text[], $2::text[]) as limits (name, value) where current_setting(name) <> value',
    [Object.keys(LIMITS), Object.values(LIMITS)],
  )
  return wrong.length === 0
}
