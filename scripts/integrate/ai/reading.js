import { requestsIn } from './design.js'
import { guideFor } from './guide.js'
import { importsOf, withImports } from './imports.js'
import { settings } from './settings.js'

/** @typedef {import('./prompt.js').Reading} Reading */
/** @typedef {import('./plain-design.js').Example} Example */

/** What the model is told to do takes some room too. */
const OURS = 8_000

/** With the marks around it. @param {string} path @param {string} text */
const lettersFor = (path, text) => text.length + 2 * path.length + 80

/** The first ones that fit. @param {Reading[]} all @param {number} letters */
function fitting(all, letters) {
  let left = letters
  return all.filter(({ path, text }) => {
    if (lettersFor(path, text) > left) return false
    left -= lettersFor(path, text)
    return true
  })
}

/** @param {string[]} paths @param {Record<string, string>} files @returns {Reading[]} */
const textsOf = (paths, files) =>
  paths.flatMap((path) => (Object.hasOwn(files, path) ? [{ path, text: files[path] ?? '' }] : []))

/**
 * What a model reads about one screen: what the documents say about it, how the plain design connects the same screen,
 * its flow with the types, the requests, and what is further away as far as that fits.
 * @param {{ files: Record<string, string>, own: Reading[], example: Example | null, blockOf: (hook: string) => string }} needs
 *   `files` is all there is to read, and `own` the screen itself
 */
export function readingFor({ files, own, example, blockOf }) {
  const { documents, guide, guideParts, code, contract, hooks: hooksFile, example: folder } = settings.reads
  const { steps, hooks, requests, flows: nearest, path: like } = example ?? NOTHING
  const flows = withImports(nearest, files)
  const named = [...own, ...textsOf(flows, files)].map(({ text }) => text).join('\n')
  const about = { steps, hooks, requests }
  const letters = settings.size.guideLetters
  const isPart = (/** @type {string} */ path) => path.startsWith(folder) && path.endsWith('.tsx')
  // The first ones matter most. What doesn't fit any more is left out.
  const wished = [
    ...textsOf(documents, files),
    { path: guide, text: guideFor(files[guide] ?? '', { whole: guideParts, about, letters }) },
    ...textsOf(code, files),
    { path: hooksFile, text: hooks.map(blockOf).join('\n') },
    ...textsOf([like, ...nearest], files),
    ...Object.keys(files)
      .filter((path) => path.startsWith(contract))
      .map((path) => ({ path, text: requestsIn(files[path] ?? '', named) })),
    ...textsOf([...flows, ...withImports([like], files).filter(isPart)], files),
    ...aroundOf(files, own),
  ]
  return fitting(once(wished, own), roomBeside(own))
}

/** @param {Reading[]} own */
const roomBeside = (own) =>
  settings.size.promptLetters -
  settings.size.troubleLetters -
  OURS -
  own.reduce((sum, { path, text }) => sum + lettersFor(path, text), 0)

/** Each only once, and nothing that is empty or stands among its own files. @param {Reading[]} all @param {Reading[]} own */
function once(all, own) {
  const known = new Set(own.map(({ path }) => path))
  return all.filter(({ path, text }) => {
    if (text === '' || known.has(path)) return false
    known.add(path)
    return true
  })
}

/** Other code that these files import themselves. @param {Record<string, string>} files @param {Reading[]} own */
function aroundOf(files, own) {
  const all = { ...files, ...Object.fromEntries(own.map(({ path, text }) => [path, text])) }
  const paths = [...new Set(own.flatMap(({ path }) => importsOf(path, all)))]
  return textsOf(paths, files).filter(({ path }) => settings.reads.around.some((folder) => path.startsWith(folder)))
}

/** @type {Example} */
const NOTHING = { path: '', words: [], steps: [], hooks: [], requests: new Set(), flows: [] }

/** For the last question: all addresses, and how the plain design joins its screens. @param {Record<string, string>} files @param {Reading[]} own */
export function readingToJoin(files, own) {
  const { documents, guide, joining } = settings.reads
  const { steps, hooks, requests } = NOTHING
  const about = { steps, hooks, requests }
  const code = [...joining.code, ...Object.keys(files).filter((path) => path.startsWith(joining.folder))]
  const letters = settings.size.guideLetters
  const wished = [
    ...textsOf(documents, files),
    { path: guide, text: guideFor(files[guide] ?? '', { whole: joining.guideParts, about, letters }) },
    ...textsOf(code, files),
  ]
  return fitting(once(wished, own), roomBeside(own))
}
