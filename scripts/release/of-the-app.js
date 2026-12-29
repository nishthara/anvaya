/**
 * What may change without the app becoming another one. This list is closed: whatever isn't on it may be of the app.
 * The front page isn't: the app never reads it, and has pages of its own.
 */
const NOT_OF_IT = [
  /^teaser\//,
  /^docs\//,
  /^(?:README|PRIVACY)\.md$/,
  /^\.github\//,
  /^scripts\/release\//,
  /^tests\/(?:behaviour|browser|integration|postgres|smoke|unit)\//,
]
/** What the live test is, what the pages promise, and what the website is built with, its rules and address too. */
const STILL_OF_IT = [
  '.github/workflows/live-test.yml',
  'docs/openapi.json',
  'scripts/release/complete.js',
  'scripts/release/design.js',
  'teaser/_headers',
  'teaser/wrangler.jsonc',
]

/** Whether a change there may make it another app, for which the live test has to be played. @param {string} path */
export const isOfTheApp = (path) => STILL_OF_IT.includes(path) || !NOT_OF_IT.some((place) => place.test(path))
