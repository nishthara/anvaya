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

/** @param {Part} part @param {AllProgress} progress */
const filesOf = ({ name, owns }, progress) => new Set([...owns, ...(progress[name]?.wrote ?? [])])

/**
 * Which line of trouble belongs to which screen. A program names a file and then goes on below it, and the player names
 * the step it waited for.
 * @param {string[]} problems @param {Part[]} parts @param {AllProgress} progress @param {Record<string, string>} files
 */
export function troubleOf(problems, parts, progress, files) {
  /** @type {Map<string, { code: string[], play: string[] }>} */
  const found = new Map(parts.map(({ name }) => [name, { code: [], play: [] }]))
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
    const named = parts.find((part) => [...filesOf(part, progress)].some((path) => line.includes(path)))?.name
    // Lines that go on about the file above them begin with a space.
    inFile = named ?? (/^\s/.test(line) ? inFile : undefined)
    if (inFile !== undefined) found.get(inFile)?.code.push(line)
  }
  return found
}

/** @type {(step: string, parts: Part[], progress: AllProgress, files: Record<string, string>) => string | undefined} */
function whoHas(step, parts, progress, files) {
  const drawn = parts.find((part) =>
    [...filesOf(part, progress)].some((path) => (files[path] ?? '').includes(`data-step="${step}"`)),
  )
  return (drawn ?? parts.find(({ steps }) => steps.includes(step)))?.name
}

/**
 * How far each screen is, once somebody has tried it. Code that a check refuses goes when its screen is given up or the
 * run is over, because a mistake there would keep all others from working.
 * @param {{ changes: Record<string, string>, screens: AllProgress }} state
 * @param {string[] | null} problems null when nobody tried it
 * @param {Part[]} parts @param {Record<string, string>} drawn the design's own files @param {{ isEnd?: boolean }} [when]
 * @returns {{ changes: Record<string, string>, screens: AllProgress }}
 */
export function settle({ changes, screens }, problems, parts, drawn, { isEnd = false } = {}) {
  const trouble = troubleOf(problems ?? [], parts, screens, { ...drawn, ...changes })
  const kept = { ...changes }
  /** @type {AllProgress} */
  const after = {}
  for (const [name, one] of Object.entries(screens)) {
    const { code = [], play = [] } = trouble.get(name) ?? {}
    const isWrong = code.length + play.length > 0 || one.is === 'mend'
    const isOver = one.tries >= settings.triesForAScreen.all
    const lines = [...code, ...play]
    after[name] = {
      ...one,
      trouble: (lines.length > 0 ? lines : one.trouble).slice(0, MOST_TROUBLE),
      is: isWrong || one.is === 'given_up' ? (isOver ? 'given_up' : 'mend') : problems === null ? one.is : 'done',
    }
    if ((isOver || isEnd) && code.length > 0) {
      for (const path of filesOf(partCalled(name, parts), screens)) delete kept[path]
      after[name].wrote = []
      after[name].trouble.unshift('An earlier answer isn’t here any more, because of these mistakes in it:')
    }
  }
  return { changes: kept, screens: after }
}

/** @type {(name: string, parts: Part[]) => Part} */
const partCalled = (name, parts) =>
  parts.find((part) => part.name === name) ?? { name, uses: [], owns: [], steps: [], example: null, mark: '' }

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

/** Those that are still to be asked about. @param {Part[]} parts @param {AllProgress} screens */
export const leftOf = (parts, screens) =>
  parts.filter(({ name }) => !['done', 'given_up', 'asked'].includes(screens[name]?.is ?? '')).map(({ name }) => name)
