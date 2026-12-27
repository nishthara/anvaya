import { AsyncLocalStorage } from 'node:async_hooks'
import type { DatabasePort } from '../../../api/src/integrations/ports'
import type { RealDatabase } from './database'

interface Stop {
  /** How many more of its questions to the database are answered before it stops. */
  left: number
  /** Only inside a transaction that has locked or changed something, where others may have to wait for it. */
  onlyHolding: boolean
  /** Not what it leaves to the background, which asks its own questions in between, sometimes more and sometimes fewer. */
  onlyItsOwn: boolean
  reached: (sql: string) => void
  goOn: Promise<void>
}

/** Something that was begun and given to the background. */
interface Left {
  /** False once the request waits for it after all. Then what it asks is the request's own. */
  isAlone: boolean
}

/** Everything that follows from a question knows this place, and the places before it. */
interface Place {
  stop: Stop
  before: Place | null
  /** Until whoever asked waits for the answer. */
  isFresh: boolean
  /** All that this is a part of. */
  within: Left[]
}

export interface Stoppable extends DatabasePort {
  stop: <T>(
    work: () => Promise<T>,
    how: { after: number; onlyHolding: boolean; onlyItsOwn?: boolean },
  ) => Promise<{ at: string | null; goOn: () => void; ends: Promise<T> }>
  /**
   * This was just begun, and goes to the background. All that was asked since the last `await` counts as asked by it, so
   * nobody may ask a question of their own right before.
   */
  leaves: (work: Promise<unknown>) => void
}

const LOCKS = /\bfor (no key )?update\b|\bfor (key )?share\b|^\s*(with|insert|update|delete)\b/i

/** Nothing here changes what is asked. It only lets a test hold one request still while another one runs. */
export function stoppable(port: DatabasePort): Stoppable {
  const places = new AsyncLocalStorage<Place>()
  let fresh: Place[] = []

  function nextPlace(): Place | undefined {
    const before = places.getStore()
    if (!before) return undefined
    const place = { ...before, before, isFresh: true, within: [...before.within] }
    places.enterWith(place)
    fresh.push(place)
    queueMicrotask(() => {
      place.isFresh = false
      fresh = fresh.filter((one) => one !== place)
    })
    return place
  }

  function wrap(db: DatabasePort, isInside: boolean): DatabasePort {
    let holds = false
    async function answered<Rows>(sql: string, rows: Promise<Rows>, place: Place | undefined): Promise<Rows> {
      const answer = await rows
      holds ||= isInside && LOCKS.test(sql)
      if (place && counts(place, holds)) {
        place.stop.left -= 1
        if (place.stop.left === 0) {
          place.stop.reached(sql)
          await place.stop.goOn
        }
      }
      return answer
    }
    return {
      query: <Row>(sql: string, params?: readonly unknown[]) => {
        const place = nextPlace()
        return answered(sql, db.query<Row>(sql, params), place)
      },
      transaction: (work) => {
        nextPlace()
        return db.transaction((tx) => work(wrap(tx, true)))
      },
    }
  }

  /** Whoever began it goes on from the place before its first questions. */
  function leaves(work: Promise<unknown>): void {
    const now = places.getStore()
    if (!now) return
    const before = beginOf(now)
    const left: Left = { isAlone: true }
    for (const place of fresh) if (beginOf(place) === before) place.within.push(left)
    places.enterWith(before)
    onceWaitedFor(work, () => (left.isAlone = false))
  }

  /** Runs this until its question number `after` is answered. `at` is that question, or null when it ended first. */
  const stop: Stoppable['stop'] = async (work, { after, onlyHolding, onlyItsOwn = false }) => {
    let goOn = (): void => undefined
    let reached = (_sql: string): void => undefined
    const at = new Promise<string>((resolve) => (reached = resolve))
    const until = new Promise<void>((resolve) => (goOn = resolve))
    const asked = { left: after, onlyHolding, onlyItsOwn, reached, goOn: until }
    const ends = places.run({ stop: asked, before: null, isFresh: false, within: [] }, work)
    const where = await Promise.race([at, ends.then(() => null)])
    // What it left to be done in the background would stop there instead, with nobody to let it go on.
    if (where === null) goOn()
    return { at: where, goOn, ends }
  }

  return { ...wrap(port, false), stop, leaves }
}

const counts = ({ stop, within }: Place, holds: boolean) =>
  (holds || !stop.onlyHolding) && !(stop.onlyItsOwn && within.some(({ isAlone }) => isAlone))

const beginOf = (place: Place): Place => (place.isFresh && place.before ? beginOf(place.before) : place)

/** Such as a look that a request gives to the background, and then waits for a while. A plain `await` can't be seen here. */
function onceWaitedFor(work: Promise<unknown>, tell: () => void): void {
  const then = work.then.bind(work)
  const told: typeof then = (...after) => {
    tell()
    return then(...after)
  }
  void Object.defineProperty(work, 'then', { value: told })
}

/** Whether this ends by itself, or has to wait for somebody else's lock. */
export function endsAlone({ pool }: Pick<RealDatabase, 'pool'>, work: Promise<unknown>): Promise<boolean> {
  const waiting = `select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`
  const end = work.then(() => true)
  const look = async (): Promise<boolean> => {
    const hasEnded = await Promise.race([end, new Promise<false>((resolve) => setTimeout(resolve, 5, false))])
    if (hasEnded) return true
    return (await pool.query(waiting)).rows.length === 0 && look()
  }
  return look()
}
