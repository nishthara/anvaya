import process from 'node:process'
import type { RealDatabase } from './database'

/** Two changes meet in 20 seconds at most, also on a busy machine. The test itself is stopped after 60. */
const LONG_MS = 30_000
const print = (text: string): void => {
  process.stdout.write(`${text}\n`)
}

interface Watch {
  /** What begins now. The one before has ended. */
  begins: (step: string, part: string) => void
  ends: () => void
}

/**
 * Says once where something is that takes too long, and what the database is doing at that moment. One long step means
 * that something waits, and many that are a little long mean that something is slow.
 */
export function tellsWhenSlow(
  { pool }: Pick<RealDatabase, 'pool'>,
  afterMs = LONG_MS,
  tell: (text: string) => void = print,
): Watch {
  const total = new Map<string, number>()
  let now = { step: 'nothing yet', part: 'nothing yet', since: performance.now() }
  let longest = { step: now.step, part: now.part, ms: 0 }

  function note(): void {
    const { step, part, since } = now
    const ms = Math.round(performance.now() - since)
    total.set(part, (total.get(part) ?? 0) + ms)
    if (ms >= longest.ms) longest = { step, part, ms }
  }

  async function say(): Promise<void> {
    const here = `${now.step}, ${now.part}, for ${String(Math.round(performance.now() - now.since))} ms`
    const parts = [...total].map(([part, ms]) => `${part} ${String(ms)} ms`).join(', ')
    const { rows } = await pool.query<{ does: string }>(
      `select concat_ws(' ', pid, state, wait_event_type, wait_event,
                round(extract(epoch from clock_timestamp() - state_change) * 1000), 'ms:',
                left(regexp_replace(query, '\\s+', ' ', 'g'), 200),
                'held up by ' || nullif(array_to_string(pg_blocking_pids(pid), ', '), '')) as does
         from pg_stat_activity
        where datname = current_database() and pid <> pg_backend_pid() and state <> 'idle' order by xact_start`,
    )
    tell(
      [
        `This is slow. Now: ${here}`,
        `Longest until now: ${longest.step}, ${longest.part}, ${String(longest.ms)} ms`,
        `All together: ${parts}`,
        ...rows.map(({ does }) => `The database: ${does}`),
      ].join('\n'),
    )
  }

  const timer = setTimeout(() => {
    say().catch(() => {
      tell('This is slow, and the database does not say why.')
    })
  }, afterMs)

  return {
    begins(step, part) {
      note()
      now = { step, part, since: performance.now() }
    },
    ends: () => {
      clearTimeout(timer)
    },
  }
}

const NOT_YET_MS = 5000

/** Before a test begins. Says who holds it up when that takes long, because the hook's own time would only say that it did. */
export async function empties(
  { pool }: Pick<RealDatabase, 'pool'>,
  tables: string,
  afterMs = NOT_YET_MS,
  tell: (text: string) => void = print,
): Promise<void> {
  const watch = tellsWhenSlow({ pool }, afterMs, tell)
  watch.begins('before the test', 'emptying the tables')
  try {
    await pool.query(`truncate ${tables} cascade`)
  } finally {
    watch.ends()
  }
}
