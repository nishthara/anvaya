import type { Call } from '../api/client'
import { hold } from './held'
import type { Flow } from './held'

/** `needs_yes`: they could talk to it, once they allow AI. `no`: show nothing, also while nobody knows yet. */
export type HelperThere = 'yes' | 'needs_yes' | 'no'

export interface HelperThereFlow extends Flow<HelperThere> {
  open: () => Promise<void>
}

/** Everything the helper does has its ordinary page too, so without an answer there is simply no way to it. */
export function createHelperThere(call: Call): HelperThereFlow {
  const state = hold<HelperThere>('no')
  return {
    now: state.now,
    watch: state.watch,
    async open() {
      const seen = await call('seeHelper', {})
      if (!seen.ok) state.set('no')
      else state.set(seen.data.isThere ? 'yes' : seen.data.needsYes ? 'needs_yes' : 'no')
    },
  }
}
