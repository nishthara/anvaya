import { plain } from '../untrusted.js'
import { US } from './git.js'

/** @typedef {import('./progress.js').AllProgress} AllProgress */

const LINE = /^Progress: (.+)$/m
const [LINES, LETTERS] = [3, 200]
const IS = ['asked', 'done', 'mend', 'given_up']
const isText = (/** @type {unknown} */ one) => typeof one === 'string'

/**
 * How far each screen is, as one line in the message of our commit. The next run goes on from there.
 * @param {AllProgress} screens @param {string[]} left
 */
export function recordOfScreens(screens, left) {
  const all = Object.entries(screens).map(([name, { is, tries, mark, wrote, trouble }]) => {
    const why = trouble.slice(0, LINES).map((line) => plain(line).slice(0, LETTERS))
    return [name, { is: is === 'asked' ? 'done' : is, tries, mark, wrote, trouble: is === 'mend' ? why : [] }]
  })
  return `Progress: ${JSON.stringify({ left, screens: Object.fromEntries(all) })}`
}

/**
 * What a commit of ours says, or null. An owner could have written it, and nobody else: whatever is used of it goes
 * through all rules again.
 * @param {string} message
 * @returns {{ left: string[], screens: AllProgress } | null}
 */
export function recordIn(message) {
  try {
    const { left, screens } = JSON.parse(LINE.exec(message)?.[1] ?? '')
    if (!Array.isArray(left) || !left.every(isText)) return null
    const known = Object.entries(screens).flatMap(([name, one]) => {
      const progress = progressOf(one)
      return progress ? [/** @type {const} */ ([name, progress])] : []
    })
    return { left, screens: Object.fromEntries(known) }
  } catch {
    return null
  }
}

/** Null when it is something else. @param {any} one @returns {import('./progress.js').Progress | null} */
export function progressOf(one) {
  const { is, tries, mark, wrote, trouble } = one ?? {}
  const isOurs =
    IS.includes(is) &&
    Number.isSafeInteger(tries) &&
    tries >= 0 &&
    isText(mark) &&
    [wrote, trouble].every((all) => Array.isArray(all) && all.every(isText))
  return isOurs ? { is, tries, mark, wrote, trouble } : null
}

/** Whether we wrote this commit, and nobody has built on it. @param {any} commit as GitHub tells it */
export const isOurCommit = ({ author, committer }) => author?.email === US.EMAIL && committer?.email === US.EMAIL

/**
 * What an earlier run found out that still holds: of every screen that is drawn as it was, with the flow as it was, and
 * whose new files are in nobody's way.
 * @param {{ screens: AllProgress, changes: Record<string, string> }} earlier @param {import('./plan.js').Part[]} parts
 * @param {Record<string, string>} drawn the design's own files
 */
export function keptOf({ screens, changes }, parts, drawn) {
  const same = parts.filter(({ name, mark, owns }) => {
    const was = screens[name]
    return was?.mark === mark && was.wrote.every((path) => owns.includes(path) || !Object.hasOwn(drawn, path))
  })
  const kept = same.map(({ name }) => /** @type {const} */ ([name, screens[name]]))
  const paths = new Set(kept.flatMap(([, one]) => one?.wrote ?? []))
  return {
    screens: /** @type {AllProgress} */ (Object.fromEntries(kept)),
    changes: Object.fromEntries(Object.entries(changes).filter(([path]) => paths.has(path))),
  }
}
