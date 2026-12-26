import { hold } from './held'
import type { Flow } from './held'

const NO_SECOND_TAP_MS = 500

/**
 * After an answer, the next one in a list may slide up under the finger, and a second quick tap was meant for the one
 * before. So wherever something is still listed, no button works for this long.
 */
export async function noSecondTap(isAnythingLeft: boolean): Promise<void> {
  if (isAnythingLeft) await new Promise((over) => setTimeout(over, NO_SECOND_TAP_MS))
}

/**
 * The same for a list that comes back onto a page that is there already, as after "Try again" or once the connection is
 * back: it may push in under a finger that meant something else. True for that moment, but not the first time, when the
 * whole page comes at once. Make it before the state that uses it.
 */
export function restsWhenBack(page: Flow<{ show: string }>): Flow<boolean> {
  const rests = hold(false)
  let before = page.now().show
  let hasAnswered = false
  let turn = 0
  async function rest(mine: number): Promise<void> {
    rests.set(true)
    await noSecondTap(true)
    if (mine === turn) rests.set(false)
  }
  page.watch(() => {
    const { show } = page.now()
    if (show === before) return
    before = show
    if (show === 'ready' && hasAnswered) void rest((turn += 1))
    if (show !== 'loading') hasAnswered = true
  })
  return rests
}
