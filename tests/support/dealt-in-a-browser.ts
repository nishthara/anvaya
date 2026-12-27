import { basename } from 'node:path'
import { dealtBy } from './dealt'
import { longestFirst, partsOf } from './parts'

/** Seconds on GitHub of the browser tests that take longest, on 27 December 2026. */
const LONG: Record<string, number> = {
  'children-stay-put.test.ts': 188,
  'family-week-circles.test.ts': 171,
  'family-week-heard-and-hidden.test.ts': 164, // Here, not yet measured there.
  'family-week-then-and-now.test.ts': 160,
  'family-week-stories.test.ts': 156,
  'a-minute-without-a-connection.test.ts': 155,
  'family-week-helper.test.ts': 154, // Here, not yet measured there.
  'integrate-tour.test.ts': 148,
  'integrate-play.test.ts': 130,
  'another-circle.test.ts': 118, // Here, not yet measured there.
  'family-week-safety.test.ts': 111,
  'lamp-can-be-read.test.ts': 90, // Here, not yet measured there.
  'home-stays-put.test.ts': 86,
  'family-week-own-time.test.ts': 82,
  'a-letter-read-by-ai.test.ts': 59,
  'goes-online.test.ts': 58, // Here, two beside each other.
  'a-story-read-to-me.test.ts': 55,
  'stories-stay-put.test.ts': 52,
  'stays-where-it-is.test.ts': 51,
  'talking-to-anvaya.test.ts': 45, // Here.
  'a-sound-is-made-ready.test.ts': 45,
  'in-a-childs-hand.test.ts': 44,
  'whose-child.test.ts': 43,
  'a-childs-shelf.test.ts': 43,
  'sharing-calmly.test.ts': 41,
  'two-parents.test.ts': 39,
  'deleting-a-circle.test.ts': 36,
  'going-out.test.ts': 34,
  'for-how-long.test.ts': 34,
  'a-lent-voice.test.ts': 33,
  'arjun-shares.test.ts': 33,
  'two-admins.test.ts': 33,
  'ways-back.test.ts': 33,
  'home-keeps-its-shape.test.ts': 30,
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
