/**
 * Where a consent, a hard day or a danger is spoken of. No figures there and no big letters: only what has to be read.
 * What stands at the end of such an address.
 */
const QUIET =
  /\/(?:admin|report|care|close|delete|reports|blocked|taken-out|deleted-circles|voice|ways-in|reset-password|come-back)$/

export const isQuiet = (address: string) => QUIET.test(address.split('?')[0] ?? '')
