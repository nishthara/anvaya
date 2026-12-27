import { basename } from 'node:path'
import { dealtBy } from './dealt'
import { longestFirst, partsOf } from './parts'

/** Seconds on GitHub of the browser tests that take longest, on 27 December 2026. */
const LONG: Record<string, number> = {
  'family-week-safety.test.ts': 166,
  'a-minute-without-a-connection.test.ts': 155,
  'family-week-helper.test.ts': 154, // Here.
  'integrate-tour.test.ts': 148,
  'family-week-circles.test.ts': 144,
  'family-week-stories.test.ts': 137,
  'family-week-then-and-now.test.ts': 131,
  'integrate-play.test.ts': 130,
  'another-circle.test.ts': 110, // From here, not yet measured there.
  'family-week-own-time.test.ts': 82,
  'lamp-beside.test.ts': 76, // Here, two beside each other.
  'goes-online.test.ts': 58, // Here, two beside each other.
  'talking-to-anvaya.test.ts': 45, // Here.
  'in-a-childs-hand.test.ts': 44,
  'whose-child.test.ts': 43,
  'sharing-calmly.test.ts': 41,
  'two-parents.test.ts': 39,
  'deleting-a-circle.test.ts': 36,
  'a-childs-shelf.test.ts': 35,
  'going-out.test.ts': 34,
  'for-how-long.test.ts': 34,
  'a-lent-voice.test.ts': 33,
  'a-sound-is-made-ready.test.ts': 33,
  'arjun-shares.test.ts': 33,
  'a-family-gathers.test.ts': 29,
  'lamp-attacks.test.ts': 29, // Here, two beside each other.
  'a-letter-to-one.test.ts': 27,
  'a-name-is-wrong.test.ts': 27,
  'puppets.test.ts': 27,
  'my-child-is-in-this.test.ts': 27,
  'family-begins.test.ts': 26,
  'our-words.test.ts': 25,
  'a-word-to-one.test.ts': 25,
}
/** Of all the others, on average. */
const SHORT = 16

export const secondsInABrowser = (path: string) => LONG[basename(path)] ?? SHORT

export const dealForBrowser = (paths: string[], count: number) => partsOf(paths, count, secondsInABrowser)

/** The long ones that there are, the longest first, for the test that none has another name by now. */
export const LONGEST_IN_A_BROWSER = longestFirst(Object.keys(LONG), secondsInABrowser)

export const ByLengthInABrowser = dealtBy(secondsInABrowser)
