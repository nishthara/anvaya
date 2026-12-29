/** `examples` are IPv6 as well, of the part that is kept for writing about them, so nobody is ever there. */
export type From = 'examples' | 'ipv4' | 'ipv6'

const some = (below: number) => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % below
const part = () => some(0x1_0000).toString(16)

const MAKES: Record<From, () => string> = {
  examples: () => `2001:db8:${part()}:${part()}::1`,
  // They only look like those of phones. Nothing is ever sent there: each is a word in a header, for the testing place.
  ipv4: () => `49.${String(36 + some(4))}.${String(some(256))}.${String(1 + some(254))}`,
  ipv6: () => `2409:4072:${part()}:${part()}:${part()}:${part()}:${part()}:${part()}`,
}

/** Made up anew, so nobody has tried anything from there. */
export const madeUpAddress = (from: From): string => MAKES[from]()

/** What an earlier step has found out, or those for examples when it said nothing. */
export const fromIn = (said: string | undefined): From => (said === 'ipv4' || said === 'ipv6' ? said : 'examples')
