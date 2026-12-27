import { withImports } from './imports.js'
import { settings } from './settings.js'

/** @typedef {import('./plan.js').Part} Part */
/**
 * How far one screen is. `asked`: its answer may be used, and nobody has tried it yet. `mend`: something went wrong.
 * `tries` counts over all runs. `wrote` is every file that its answers wrote.
 * @typedef {{ is: 'asked' | 'done' | 'mend' | 'given_up', tries: number, mark: string, wrote: string[], trouble: string[] }} Progress
 * @typedef {Record<string, Progress>} AllProgress
 */

const MOST_TROUBLE = 25
const NO_START = 'No flow could be played'
const WAITED = /waited for data-step="([^"]+)"/

/** @typedef {{ code: string[], play: string[], files: Set<string> }} Trouble `files` are those that the lines about code name */

/** @param {Part} part @param {AllProgress} progress */
const filesOf = ({ name, owns }, progress) => new Set([...owns, ...(progress[name]?.wrote ?? [])])

/**
 * Which line of trouble belongs to which screen. A program names a file and then goes on below it, and the player names
 * the step it waited for.
 * @param {string[]} problems @param {Part[]} parts @param {AllProgress} progress @param {Record<string, string>} files
 */
export function troubleOf(problems, parts, progress, files) {
  /** @type {Map<string, Trouble>} */
  const found = new Map(parts.map(({ name }) => [name, { code: [], play: [], files: new Set() }]))
  const joining = parts.find(({ isJoining }) => isJoining === true)?.name
  // Before they are joined nobody can be sure to reach a screen, so a stop says nothing about it.
  const isJoined = joining === undefined || progress[joining] !== undefined
  /** @type {string | undefined} */
  let inFile
  for (const line of problems) {
    const step = WAITED.exec(line)?.[1]
    if (step !== undefined || line.startsWith(NO_START)) {
      const name = step === undefined ? joining : whoHas(step, parts, progress, files)
      if (isJoined && name !== undefined) found.get(name)?.play.push(line)
      continue
    }
    const named = nearestIn(line, parts, progress)
    // Lines that go on about the file above them begin with a space.
    inFile = named?.name ?? (/^\s/.test(line) ? inFile : undefined)
    if (inFile === undefined) continue
    found.get(inFile)?.code.push(line)
    if (named) found.get(inFile)?.files.add(named.path)
  }
  return found
}

/** The file that a line names first, and its screen. What it speaks of after that is only why. @param {string} line @param {Part[]} parts @param {AllProgress} progress */
function nearestIn(line, parts, progress) {
  return parts
    .flatMap((part) => [...filesOf(part, progress)].map((path) => ({ name: part.name, path, at: line.indexOf(path) })))
    .filter(({ at }) => at >= 0)
    .sort((one, other) => one.at - other.at || other.path.length - one.path.length)[0]
}

/** @type {(step: string, parts: Part[], progress: AllProgress, files: Record<string, string>) => string | undefined} */
function whoHas(step, parts, progress, files) {
  const drawn = parts.find((part) =>
    [...filesOf(part, progress)].some((path) => (files[path] ?? '').includes(`data-step="${step}"`)),
  )
  return (drawn ?? parts.find(({ steps }) => steps.includes(step)))?.name
}

/** @param {Progress} one */
const isOver = ({ tries }) => tries >= settings.triesForAScreen.all

/**
 * How far one screen is after somebody has tried it. While nobody knows what the checks say, it stays as it was.
 * @param {Progress} one @param {Trouble | undefined} trouble @param {boolean} isChecked
 * @returns {Progress}
 */
function judged(one, trouble, isChecked) {
  const lines = [...(trouble?.code ?? []), ...(trouble?.play ?? [])]
  const isWrong = lines.length > 0 || one.is === 'mend' || one.is === 'given_up'
  if (!isWrong) return { ...one, is: isChecked ? 'done' : one.is }
  const why = (lines.length > 0 ? lines : one.trouble).slice(0, MOST_TROUBLE)
  return { ...one, trouble: why, is: isOver(one) ? 'given_up' : 'mend' }
}

/**
 * How far each screen is, once somebody has tried it. Code that a check refuses goes when its screen is given up or the
 * run is over, because a mistake there would keep all others from working.
 * @param {{ changes: Record<string, string>, screens: AllProgress }} state
 * @param {{ problems: string[], isChecked: boolean } | null} tried null when nobody tried it
 * @param {Part[]} parts @param {Record<string, string>} drawn the design's own files @param {{ isEnd?: boolean }} [when]
 * @returns {{ changes: Record<string, string>, screens: AllProgress }}
 */
export function settle({ changes, screens }, tried, parts, drawn, { isEnd = false } = {}) {
  const { problems, isChecked } = tried ?? { problems: [], isChecked: false }
  const lines = isChecked ? problems : problems.filter((line) => !line.startsWith(NO_START))
  const trouble = troubleOf(lines, parts, screens, { ...drawn, ...changes })
  /** @type {AllProgress} */
  const after = Object.fromEntries(
    Object.entries(screens).map(([name, one]) => [name, judged(one, trouble.get(name), isChecked)]),
  )
  const refused = Object.entries(after).flatMap(([name, one]) => {
    const { code = [], files = new Set() } = trouble.get(name) ?? {}
    return code.length > 0 && (isOver(one) || isEnd) ? [{ name, files }] : []
  })
  return takeOut(refused, { changes, screens: after }, parts, drawn)
}

/**
 * Takes out what refused screens wrote, but for the parts that others use and nothing is wrong with. Whoever uses a part
 * that goes is open again, and goes too when it has no try left.
 * @param {{ name: string, files: Set<string> }[]} refused @param {{ changes: Record<string, string>, screens: AllProgress }} state
 * @param {Part[]} parts @param {Record<string, string>} drawn
 */
function takeOut(refused, { changes, screens }, parts, drawn) {
  const kept = { ...changes }
  const after = { ...screens }
  const waiting = [...refused]
  const gone = new Set()
  // More may be added meanwhile.
  for (const { name, files } of waiting) {
    const part = parts.find((one) => one.name === name)
    const was = after[name]
    if (!part || !was || gone.has(name)) continue
    gone.add(name)
    const now = { ...drawn, ...kept }
    const others = parts
      .filter((one) => one.name !== name && one.isJoining !== true && !gone.has(one.name))
      .map((one) => ({ name: one.name, needs: new Set(withImports([...filesOf(one, after), ...one.uses], now)) }))
    const isShared = (/** @type {string} */ path) => others.some(({ needs }) => needs.has(path))
    const out = [...filesOf(part, after)].filter(
      (path) => Object.hasOwn(kept, path) && (files.has(path) || !isShared(path)),
    )
    for (const path of out) delete kept[path]
    after[name] = {
      ...was,
      wrote: was.wrote.filter((path) => !out.includes(path)),
      trouble: ['An earlier answer isn’t here any more, because of these mistakes in it:', ...was.trouble],
    }
    for (const { name: user, needs } of others) {
      const one = after[user]
      const lost = out.filter((path) => needs.has(path))
      if (!one || lost.length === 0) continue
      const why = `It uses ${lost.join(', ')}, which is as it was drawn again.`
      after[user] = { ...one, is: isOver(one) ? 'given_up' : 'mend', trouble: [why] }
      if (isOver(one)) waiting.push({ name: user, files: new Set() })
    }
  }
  return { changes: kept, screens: after }
}

/**
 * The next question, or null: first what went wrong, then the screens in their order, and what joins them at the end.
 * @param {Part[]} parts @param {AllProgress} screens
 * @param {Record<string, number>} triesNow how often each was asked in this run
 */
export function nextOf(parts, screens, triesNow) {
  const isOpen = (/** @type {Part} */ { name }) => !screens[name] || screens[name].is === 'mend'
  const mayAsk = (/** @type {Part} */ part) => isOpen(part) && (triesNow[part.name] ?? 0) < settings.triesForAScreen.run
  const drawn = parts.filter(({ isJoining }) => isJoining !== true)
  const last = parts.find(({ isJoining }) => isJoining === true)
  return (
    drawn.find((part) => mayAsk(part) && screens[part.name]?.is === 'mend') ??
    drawn.find(mayAsk) ??
    // It has to see how the screens came out.
    (last && !drawn.some(isOpen) && mayAsk(last) ? last : null)
  )
}

/** Those that are still open: to be asked about, or answered and never tried. @param {Part[]} parts @param {AllProgress} screens */
export const leftOf = (parts, screens) =>
  parts.filter(({ name }) => !['done', 'given_up'].includes(screens[name]?.is ?? '')).map(({ name }) => name)
