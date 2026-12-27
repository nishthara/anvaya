import { basename } from 'node:path'
import { dealtBy } from './dealt'
import { longestFirst, partsOf } from './parts'

/** Seconds of the browser tests that take longest, two beside each other, on 27 December 2026. Not yet measured on GitHub. */
const LONG: Record<string, number> = {
  'a-minute-without-a-connection.test.ts': 141,
  'integrate-tour.test.ts': 131,
  'integrate-play.test.ts': 105,
  'lamp-beside.test.ts': 76,
  'goes-online.test.ts': 58,
  'sharing-calmly.test.ts': 42,
  'lamp-attacks.test.ts': 29,
  'in-a-childs-hand.test.ts': 26,
  'deleting-a-circle.test.ts': 26,
  'a-letter-to-one.test.ts': 26,
  'whose-child.test.ts': 22,
  'chrome-dies.test.ts': 20,
  'a-sound-is-made-ready.test.ts': 20,
  'arjun-shares.test.ts': 19,
  'two-parents.test.ts': 18,
  'for-how-long.test.ts': 17,
  'a-family-gathers.test.ts': 17,
  'a-childs-shelf.test.ts': 17,
  'lamp-how-long.test.ts': 16,
  'lamp-needs-help.test.ts': 15,
  'a-lent-voice.test.ts': 15,
}
const SHORT = 8

export const secondsInABrowser = (path: string) => LONG[basename(path)] ?? SHORT

export const dealForBrowser = (paths: string[], count: number) => partsOf(paths, count, secondsInABrowser)

/** The long ones that there are, the longest first, for the test that none has another name by now. */
export const LONGEST_IN_A_BROWSER = longestFirst(Object.keys(LONG), secondsInABrowser)

export const ByLengthInABrowser = dealtBy(secondsInABrowser)
