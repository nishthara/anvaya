import { createHash } from 'node:crypto'
import { withImports } from './imports.js'
import { readPlainDesign } from './plain-design.js'
import { stepsIn, screensOf } from './screens.js'
import { settings } from './settings.js'

/** @typedef {import('./plain-design.js').Example} Example */
/**
 * One question. `mark` stands for the screen as it was drawn and for its flow, so whoever has the same one keeps its result.
 * @typedef {{ name: string, uses: string[], owns: string[], steps: string[], example: Example | null, mark: string, isJoining?: boolean }} Part
 * @typedef {{ parts: Part[], empty: string[], blockOf: (hook: string) => string, files: Record<string, string> }} Plan
 *   `empty` are screens without anything to tap or fill in, so there is nothing to ask. `files` is all there is to read
 */

/** The last question. No screen can have this name. */
export const JOINING = 'What joins the screens'
const SOMETHING = /\bon(?:Click|Submit|Change)\b|\bdata-step\b|<(?:button|input|textarea|select|form)\b/

/** @param {string[]} texts */
const markOf = (texts) => createHash('sha256').update(JSON.stringify(texts)).digest('hex').slice(0, 16)

/**
 * All questions about a design, in their order. No model is asked for this.
 * @param {{ design: import('./round.js').Design, files: Record<string, string>, changed: string[] }} needs
 *   `changed` is what the pull request changes. The rest of a design is connected already, or somebody else's
 * @returns {Plan}
 */
export function planFor({ design, files, changed }) {
  const { likeOf, blockOf } = readPlainDesign(files)
  const isNew = (/** @type {string[]} */ paths) => paths.some((path) => changed.includes(path))
  const textOf = (/** @type {string[]} */ paths) => paths.map((path) => design.files[path] ?? files[path] ?? '')

  const screens = screensOf(design.files, design.joins, likeOf)
    .filter(({ owns }) => isNew(owns))
    .map(({ name, path, uses, owns }) => {
      const text = textOf(uses).join('\n')
      const example = likeOf({ path, text })
      const steps = [...new Set([...stepsIn(text), ...(example?.steps ?? [])])]
      return {
        ...{ name, uses, owns, steps, example },
        mark: markOf([...textOf(owns), ...textOf(example?.flows ?? [])]),
      }
    })
  const hasSomething = (/** @type {Part} */ { uses, example }) =>
    example !== null || SOMETHING.test(textOf(uses).join('\n'))
  const parts = screens.filter(hasSomething)
  const owns = design.joins.filter((path) => Object.hasOwn(design.files, path))
  const reached = new Set(withImports(owns, design.files))
  // A screen itself is the first of its files.
  const isAlone = parts.some(({ uses: [path = ''] }) => !reached.has(path))
  const joining = {
    name: JOINING,
    uses: owns,
    owns,
    steps: [],
    example: null,
    mark: markOf([...textOf(owns), ...parts.map(({ name }) => name)]),
    isJoining: true,
  }
  return {
    parts: owns.length > 0 && parts.length > 0 && (isAlone || isNew(owns)) ? [...parts, joining] : parts,
    empty: screens.filter((one) => !hasSomething(one)).map(({ name }) => name),
    ...{ blockOf, files },
  }
}

/** The folders in which a question may add files. @param {Part} part */
export const roomOf = ({ owns, isJoining }) =>
  isJoining === true
    ? []
    : [...new Set(owns.map((path) => path.slice(0, path.lastIndexOf('/') + 1)))].filter((path) =>
        Object.values(settings.designs)
          .flat()
          .some((folder) => path.startsWith(folder)),
      )
