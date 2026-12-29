import { needed } from './choices'
import type { Settings } from './choices'
import { PlainError } from './core/plain-error'
import type { From } from './integrations/supabase'

/** Which addresses the journeys use in the testing place. Fixed words only: anybody can read them. */

const NEW_KIND = 'sb_secret_'
const NAMES: Record<From, string> = { examples: 'example', ipv4: 'ordinary IPv4', ipv6: 'ordinary IPv6' }

/** Before anything is asked with it. */
export function refuseOldKey(settings: Settings): void {
  if (needed(settings, 'SUPABASE_SECRET_KEY').trim().startsWith(NEW_KIND)) return
  throw new PlainError(
    `SUPABASE_SECRET_KEY doesn't start with ${NEW_KIND}. Copy a secret key at Supabase, under API Keys. Nothing was touched, and this was no live test.`,
  )
}

/** Tells it, and gives back what the journeys have to know. Without a kind that does, they wait before each password. */
export function chosenFrom(from: From | null, print: (text: string) => void): From | 'slowly' {
  // GitHub shows a warning in yellow, on the page of the run.
  print(
    from
      ? `The journeys use ${NAMES[from]} addresses.`
      : "::warning title=This run goes slowly::It waits before each password. Owners: see 'This run goes slowly' in docs/GOING_LIVE.md.",
  )
  return from ?? 'slowly'
}
