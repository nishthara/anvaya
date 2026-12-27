import { FLOWS } from '../flows.js'
import { importsOf, withImports } from './imports.js'
import { settings } from './settings.js'

const CODE = /\.tsx?$/
const IN_SCREENS = /\/screens\/.*\.tsx$/
const STEP = /\bdata-step=(?:"([^"]+)"|\{'([^']+)'\})/g
const NAMED = /'(\w+)'/g

/** @typedef {{ name: string, path: string, uses: string[], owns: string[] }} Screen `owns` is what only its question may change */

/** @param {string} path */
export const wordsOf = (path) =>
  (path.split('/').at(-1) ?? '')
    .replace(/(?:Screen)?\.tsx$/, '')
    .replaceAll(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .split('-')

/** Such as "home/SignInScreen", because two may have the same last part. @param {string} path */
const nameOf = (path) => (path.split('/screens/')[1] ?? path).replace(/\.tsx$/, '').replaceAll(/[^\w./-]/g, '_')

/** Each file that is a screen of its own: no other screen is made of it, or something else opens it too. @param {Record<string, string>} files */
export function rootsIn(files) {
  const isScreen = (/** @type {string} */ path) => IN_SCREENS.test(path)
  const importedBy = (/** @type {string[]} */ paths) =>
    new Set(paths.flatMap((path) => importsOf(path, files).filter((one) => one !== path)))
  const paths = Object.keys(files)
  const [parts, opened] = [importedBy(paths.filter(isScreen)), importedBy(paths.filter((path) => !isScreen(path)))]
  return paths.filter((path) => isScreen(path) && (!parts.has(path) || opened.has(path)))
}

/** @param {string} text */
export const stepsIn = (text) => [...text.matchAll(STEP)].map(([, plain, braced]) => plain ?? braced ?? '')

const ORDER = FLOWS.filter(({ apart }) => apart !== true).flatMap(({ steps }) => steps.map(({ name }) => name))
/** How early a family comes to it. @param {string[]} steps */
const turnOf = (steps) => Math.min(ORDER.length, ...steps.map((step) => ORDER.indexOf(step)).filter((at) => at >= 0))

/**
 * One for each question, in the order in which a family comes to them, by the plain design's screen that does the same.
 * A file that several screens use belongs to the first of them. The others only read it.
 * @param {Record<string, string>} files the design with what joins it
 * @param {string[]} joins
 * @param {(screen: { path: string, text: string }) => { steps: string[] } | null} likeOf
 * @returns {Screen[]}
 */
export function screensOf(files, joins, likeOf) {
  const roots = rootsIn(files).map((path) => {
    const uses = withImports([path], files).filter((one) => CODE.test(one))
    const text = uses.map((one) => files[one]).join('\n')
    return { path, uses, at: turnOf([...stepsIn(text), ...(likeOf({ path, text })?.steps ?? [])]) }
  })
  roots.sort((one, other) => one.at - other.at || one.path.localeCompare(other.path))
  const taken = new Set([...joins, ...roots.map(({ path }) => path)])
  return roots.map(({ path, uses }) => {
    const owns = uses.filter((one) => one === path || !taken.has(one))
    for (const one of owns) taken.add(one)
    return { name: nameOf(path), path, uses, owns }
  })
}

/** @typedef {{ path: string, words: string[], steps: string[], requests: Set<string> }} Known a screen of the plain design */

/**
 * Finds the screen of the plain design that does the same: by its step names, by what it asks the backend for, and by
 * its name. What many screens ask for says little.
 * @param {Known[]} known
 */
export function likeIn(known) {
  /** @param {string} request */
  const worth = (request) => 1 / known.filter(({ requests }) => requests.has(request)).length
  return (/** @type {{ path: string, text: string }} */ { path, text }) => {
    const steps = new Set(stepsIn(text))
    const words = wordsOf(path)
    const same = Object.entries(settings.sameAs).find(([name]) => name === words.join('-'))?.[1]
    const given = known.find((one) => one.words.join('-') === same)
    if (given) return given
    const asks = [...new Set([...text.matchAll(NAMED)].map(([, name = '']) => name))]
    const scored = known.map((one) => ({
      one,
      points:
        one.steps.filter((step) => steps.has(step)).length +
        asks.filter((ask) => one.requests.has(ask)).reduce((sum, ask) => sum + worth(ask), 0) +
        (2 * one.words.filter((word) => words.includes(word)).length) / Math.max(one.words.length, words.length),
    }))
    const best = scored.reduce(
      (/** @type {typeof scored[number] | null} */ a, b) => (b.points > (a?.points ?? 0) ? b : a),
      null,
    )
    return best?.one ?? null
  }
}
