import type { EndpointName, PersonId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { atMost } from './at-most'
import type { OpenTabs } from './open-tabs'
import type { Overheard } from './overheard'
import type { WhoIsHere } from './who-is-here'

interface UnsentNeeds {
  here: Pick<WhoIsHere, 'who' | 'leaves'>
  overheard: Pick<Overheard, 'leaves'>
  tabs: OpenTabs
  /** Forgets what this person said or typed here and never sent. */
  forget: (whose: PersonId) => Promise<void>
}

const SOON_MS = 5000
/** After these errors nobody knows whether it was done. */
const mayBeDone = (result: Result<unknown>) => result.ok || ['offline', 'internal'].includes(result.error)
/** Only then do other tabs begin anew, because somebody may still be writing there. */
const isOut = (name: EndpointName, result: Result<unknown>) =>
  result.ok || (name === 'signOut' && result.error === 'sign_in_required')

/**
 * What wasn't sent stays on the phone until they sign out here themselves, or close their account. When they are only
 * signed out from elsewhere, it is there again once they are back. Every other open tab of theirs begins anew once
 * either is done.
 */
export function createUnsent({ here, overheard, tabs, forget }: UnsentNeeds) {
  const whoLeaves = () => here.who() as PersonId | null
  const forgets = (whose: PersonId | null) => (whose ? atMost(forget(whose), undefined) : Promise.resolve())

  tabs.hear(({ whose, at }) => {
    // A tab that doesn't know who is there may be somebody else's, as behind a private link.
    if (here.who() !== whose) return
    overheard.leaves()
    here.leaves()
    // Until now somebody could type on here. What is there much later is from after they came back.
    if (Date.now() - at < SOON_MS) void forget(whose)
  })

  return {
    /** The same requests. */
    listenIn: (call: Call): Call => {
      return async (name, input, as) => {
        if (name !== 'signOut' && name !== 'closeAccount') return call(name, input, as)
        const whose = whoLeaves()
        // Before it is asked for, so it goes whatever is answered. The page has said so.
        if (name === 'signOut') await forgets(whose)
        const result = await call(name, input, as)
        // An account that wasn't closed keeps everything, as after a wrong password.
        if (name === 'closeAccount' && mayBeDone(result)) await forgets(whose)
        if (whose && isOut(name, result)) tabs.tell({ whose, at: Date.now() })
        return result
      }
    },
  }
}
