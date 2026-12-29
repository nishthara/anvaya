import { TooManyTries } from '../ports'

/** Asks whether a password is right, for somebody at this address. */
type Check = (email: string, password: string, address: string) => Promise<unknown>

/** Nobody has it, and nobody can: this name is kept for examples. */
const NOBODY = 'nobody@example.com'
/** It allows about 30 at once. */
const AT_ONCE = 20
const MOST_WAVES = 4
const OTHERS = 3

const some = () => crypto.getRandomValues(new Uint16Array(1))[0]?.toString(16) ?? '0'
/** Made up anew, so nobody has tried anything from there. */
const newAddress = () => `2001:db8:${some()}:${some()}::1`

/**
 * Whether Supabase counts tries with a password for each address that we name. Otherwise all count as ours, and a few
 * people stop everybody. It never says which, so this tries too often from one address, and then once from others.
 * Also true when no number of tries was too many.
 */
export async function countsEachAddress(check: Check): Promise<boolean> {
  /** True when at least one of them was too many. */
  const areTooMany = async (addresses: string[]) => {
    const tries = await Promise.allSettled(addresses.map((address) => check(NOBODY, 'mangoes', address)))
    const refused = tries.filter((one) => one.status === 'rejected').map(({ reason }) => reason as Error)
    const [other] = refused.filter((error) => !(error instanceof TooManyTries))
    if (other) throw other
    return refused.length > 0
  }
  const one = newAddress()
  for (let wave = 0; wave < MOST_WAVES; wave += 1) {
    if (await areTooMany(Array.from({ length: AT_ONCE }, () => one)))
      return !(await areTooMany(Array.from({ length: OTHERS }, newAddress)))
  }
  return true
}
