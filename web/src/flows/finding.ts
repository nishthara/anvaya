import type { Entry, Happened, RequestInput } from '@anvaya/shared'
import type { Result } from '../api/client'
import { hold } from './held'
import type { Flow } from './held'
import { arrivedAt, createOlder, timelineOf } from './older'
import type { Some, TimelineShown } from './older'

export interface Search {
  /** By when things reached them, or by when they happened. The second has only what somebody has dated. */
  by: 'arrived' | 'happened'
  /** As exactly as they know it: a year, a month or a day. Null for all of it. */
  on: Happened | null
}

/** A timeline in which one can find a day. */
export interface Found extends Pick<TimelineShown, 'timeline' | 'more'> {
  search: Search
  /** After `failed`, `open()` tries again. Until it is `nothing`, never say that there is nothing on that day. */
  looking: 'nothing' | 'looking' | 'failed'
}

const two = (n: number) => String(n).padStart(2, '0')

/** The first and the last day that "1974", "June 1974" or "2 June 1974" may mean. */
export function daysOf({ year, month, day }: Happened): { from: string; to: string } {
  const on = (m: number, d: number) => `${String(year).padStart(4, '0')}-${two(m)}-${two(d)}`
  if (month === undefined) return { from: on(1, 1), to: on(12, 31) }
  if (day !== undefined) return { from: on(month, day), to: on(month, day) }
  // The calendar repeats every 400 years, and JavaScript misreads the years before 100.
  const last = new Date(Date.UTC(2000 + (year % 400), month, 0)).getUTCDate()
  return { from: on(month, 1), to: on(month, last) }
}

type Asked = Pick<RequestInput<'seeTimeline'>, 'order' | 'from' | 'to' | 'before'>
type First = Result<Some<Entry>>

export interface Finding extends Pick<Flow<unknown>, 'watch'> {
  now: () => Found
  more: () => Promise<void>
  /** `withRest` asks for what else the page needs, beside the first days. Gives back that rest. */
  load: <T>(
    mayStay: () => boolean,
    withRest: (first: Promise<First>) => Promise<Result<{ first: Some<Entry>; rest: T }>>,
  ) => Promise<Result<T>>
  /** Say it before loading again. */
  lookAgain: () => void
  /** Shows only those days, or everything in another order. Load after it. */
  lookFor: (search: Search) => void
}

export function createFinding(ask: (asked: Asked) => Promise<First>): Finding {
  let search: Search = { by: 'arrived', on: null }
  const asked = (): Asked => ({ order: search.by, ...(search.on && daysOf(search.on)) })
  const older = createOlder((before) => ask({ ...asked(), before }), arrivedAt)
  const looking = hold<Found['looking']>('nothing')

  return {
    now: () => ({ ...timelineOf(older), search, looking: looking.now() }),
    watch(changed) {
      const stops = [older.watch(changed), looking.watch(changed)]
      return () => {
        for (const stop of stops) stop()
      }
    },
    more: older.more,
    async load(mayStay, withRest) {
      const begin = older.begin()
      const mine = search
      const all = await withRest(ask(asked()))
      // They are looking for something else by now, and that answer comes by itself.
      if (mine !== search) return all.ok ? { ok: false, error: 'offline' } : all
      if (!all.ok) {
        if (looking.now() === 'looking') looking.set('failed')
        return all
      }
      await begin(all.data.first, mayStay)
      if (mine === search) looking.set('nothing')
      return { ok: true, data: all.data.rest }
    },
    lookAgain() {
      if (looking.now() === 'failed') looking.set('looking')
    },
    lookFor(wanted) {
      search = wanted
      older.forget()
      looking.set('looking')
    },
  }
}
