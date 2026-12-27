import { afterAll } from 'vitest'

const RealDate = globalThis.Date
let ahead = 0

/** Every `new Date()` and `Date.now()` in here, so also the backend's and its database's, which asks the same clock. */
class MovedDate extends RealDate {
  constructor(...given: [] | [number | string | Date]) {
    if (given.length === 0) super(RealDate.now() + ahead)
    else super(...given)
  }
  static override now(): number {
    return RealDate.now() + ahead
  }
}

/** The same for a page, before anything in it runs and again whenever the time was moved. */
const IN_A_PAGE = `(ahead) => {
  if (window.moveClock) return window.moveClock(ahead)
  window.moveClock = (to) => void (ahead = to)
  const Real = Date
  window.Date = class extends Real {
    constructor(...given) {
      if (given.length === 0) super(Real.now() + ahead)
      else super(...given)
    }
    static now() {
      return Real.now() + ahead
    }
  }
}`

/**
 * It goes on from `begins`, and jumps when it is told to. Call it before the backend starts. Everything has to live in
 * this process, or in a page that runs `inPage`.
 */
export function movesTheClock(begins: string) {
  ahead = RealDate.parse(begins) - RealDate.now()
  globalThis.Date = MovedDate as DateConstructor
  afterAll(() => {
    globalThis.Date = RealDate
  })
  return {
    /** Only forwards, as real time does. */
    moveTo(when: string | Date) {
      const to = new RealDate(when).getTime()
      if (to <= Date.now()) throw new Error(`It is ${new Date().toISOString()} already`)
      ahead = to - RealDate.now()
    },
    inPage: () => `(${IN_A_PAGE})(${String(ahead)})`,
  }
}
export type Clock = ReturnType<typeof movesTheClock>
