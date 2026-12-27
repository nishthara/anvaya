import { useAddress } from './router'

const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
/** The pages that something is opened from, letter by letter: anybody can write an address and send it to somebody. */
const OURS = new RegExp(
  `^/(?:me/(?:timeline|only-mine)(?:\\?at=${ID})?|circles/${ID}(?:/aloud|\\?at=${ID})?|children(?:/${ID}|\\?circle=${ID})?|letters)$`,
  'u',
)

/** Says on the way to a page where they come from. */
export const cameFrom = (to: string, from: string) =>
  `${to}${to.includes('?') ? '&' : '?'}from=${encodeURIComponent(from)}`

/** Where "back" leads on the page at this address. */
export function wayBack(address: string, usual: string): string {
  const [, asked] = /^[^?#]*\?([^#]*)/u.exec(address) ?? []
  const from = new URLSearchParams(asked).get('from')
  return from !== null && OURS.test(from) ? from : usual
}

export const useWayBack = (usual: string) => wayBack(useAddress(), usual)
