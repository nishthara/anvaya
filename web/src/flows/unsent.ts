import type { PersonId } from '@anvaya/shared'
import type { Call } from '../api/client'

interface UnsentNeeds {
  /** Whose the page is now. */
  who: () => string | null
  /** Forgets what this person said or typed here and never sent. */
  forget: (whose: PersonId) => Promise<void>
}

/** After these nobody knows whether it was done. */
const NOT_KNOWN = new Set<string>(['offline', 'internal'])

/**
 * What wasn't sent stays on the phone until they sign out here themselves, or close their account. When they are only
 * signed out from elsewhere, it is there again once they are back.
 */
export function createUnsent({ who, forget }: UnsentNeeds) {
  const forgetTheirs = async () => {
    const whose = who() as PersonId | null
    if (whose) await forget(whose)
  }

  return {
    /** The same requests. */
    listenIn: (call: Call): Call => {
      return async (name, input, as) => {
        // Before it is asked for, so it goes whatever is answered. The page has said so.
        if (name === 'signOut') await forgetTheirs()
        const result = await call(name, input, as)
        // An account that wasn't closed keeps everything, as after a wrong password.
        if (name === 'closeAccount' && (result.ok || NOT_KNOWN.has(result.error))) await forgetTheirs()
        return result
      }
    },
  }
}
