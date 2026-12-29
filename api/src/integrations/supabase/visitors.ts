import { TooManyTries } from '../ports'
import { madeUpAddress } from './made-up-address'
import type { From } from './made-up-address'

/** Asks whether a password is right, for somebody at this address. */
type Check = (email: string, password: string, address: string) => Promise<unknown>

/** Nobody has it, and nobody can: this name is kept for examples. */
const NOBODY = 'nobody@example.com'
const KINDS: From[] = ['examples', 'ipv4', 'ipv6']
const AT_ONCE = 20
const MOST_WAVES = 4
const OTHERS = 3

/**
 * The first kind of address that Supabase tells apart, or null. It never says so, and one kind can do where another
 * doesn't. Nothing has to be waited for in between: what one kind has used up is not the next one's, if that does.
 */
export async function kindToldApart(check: Check): Promise<From | null> {
  for (const from of KINDS) if (await isToldApart(check, from)) return from
  return null
}

/** Tries too often from one address, and then at once from others. Also true when no number of tries was too many. */
async function isToldApart(check: Check, from: From): Promise<boolean> {
  const one = madeUpAddress(from)
  const wave = Array.from({ length: AT_ONCE }, () => one)
  for (let waves = 0; waves < MOST_WAVES; waves += 1) {
    if (await areTooMany(check, wave)) {
      const others = Array.from({ length: OTHERS }, () => madeUpAddress(from))
      return !(await areTooMany(check, others))
    }
  }
  return true
}

/** Whether one of them was refused for that. */
async function areTooMany(check: Check, addresses: string[]): Promise<boolean> {
  const tries = await Promise.allSettled(addresses.map((address) => check(NOBODY, 'mangoes', address)))
  const errors = tries.filter((one) => one.status === 'rejected').map(({ reason }) => reason as Error)
  const other = errors.find((error) => !(error instanceof TooManyTries))
  if (other) throw other
  return errors.length > 0
}
