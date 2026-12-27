import { hold } from './held'
import type { Flow } from './held'
import type { PageState } from './page'

const NO_SECOND_TAP_MS = 500

/**
 * After an answer, the next one in a list may slide up under the finger, and a second quick tap was meant for the one
 * before. So wherever something is still listed, no button works for this long.
 */
export async function noSecondTap(isAnythingLeft: boolean): Promise<void> {
  if (isAnythingLeft) await new Promise((over) => setTimeout(over, NO_SECOND_TAP_MS))
}

/** Whether a line has gone, or stands elsewhere, so that another one may be under the finger now. */
const hasMoved = (before: string[], now: string[]) =>
  before.join('\n') !== now.filter((line) => before.includes(line)).join('\n')

/**
 * The same for what nobody tapped: a line went because of somebody else, or on another phone of theirs, or the list comes
 * back onto a page that is there already, as after "Try again" or once the connection is back. True for that moment, but
 * not the first time, when the whole page comes at once. Make it before the state that uses it, and take no answer while
 * it is true. Where lines may stay, `createStill` is better.
 */
export function restsWhenMoved<T>(page: Flow<PageState<T>>, linesOf: (data: T) => string[]): Flow<boolean> {
  const rests = hold(false)
  let before = page.now().show
  let lines: string[] = []
  let hasAnswered = false
  let turn = 0
  async function rest(mine: number): Promise<void> {
    rests.set(true)
    await noSecondTap(true)
    if (mine === turn) rests.set(false)
  }
  page.watch(() => {
    const now = page.now()
    const isBack = now.show !== before
    before = now.show
    if (now.show === 'ready') {
      const next = linesOf(now.data)
      if (hasAnswered && (isBack || (next.length > 0 && hasMoved(lines, next)))) void rest((turn += 1))
      lines = next
    }
    if (now.show !== 'loading') hasAnswered = true
  })
  return rests
}
