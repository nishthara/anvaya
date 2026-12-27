import { Said } from '../github.js'
import { settings } from './settings.js'

const CODE = /\.(?:tsx?|css)$/
/** @typedef {Pick<ReturnType<typeof import('./git.js').openRepository>, 'list' | 'read'>} Repository */

/** @param {string} name */
const joinsOf = (name) => Object.entries(settings.joins).find(([id]) => id === name)?.[1] ?? []

/**
 * A design, as text. What is no plain code is only named.
 * @param {Repository} repository
 * @param {string} sha
 * @param {string} name
 * @returns {import('./round.js').Design}
 */
export function findDesign(repository, sha, name) {
  const folders = Object.entries(settings.designs).find(([id]) => id === name)?.[1]
  if (!folders) throw new Said('There is no such design')
  const joins = joinsOf(name)
  const all = repository.list(sha, [...new Set([...folders, ...joins])])
  const code = all.filter(
    ({ path, isFile, bytes }) => isFile && CODE.test(path) && bytes <= settings.size.promptLetters,
  )
  const files = Object.fromEntries(code.map(({ path }) => [path, repository.read(sha, path)]))
  return { files, others: all.map(({ path }) => path).filter((path) => !Object.hasOwn(files, path)), folders, joins }
}

/**
 * All there is to read besides a design, as text: the documents, the flows, the contract and the plain design.
 * @param {Repository} repository
 * @param {string} sha
 * @returns {Record<string, string>}
 */
export function findReading(repository, sha) {
  const { documents, guide, code, joining, around, flows, example, contract } = settings.reads
  const paths = [...documents, guide, ...code, ...joining.code, joining.folder, ...around, flows, example, contract]
  const files = repository.list(sha, paths).filter(({ path, isFile }) => isFile && /\.(?:tsx?|md)$/.test(path))
  return Object.fromEntries(files.map(({ path }) => [path, repository.read(sha, path)]))
}

/** The requests of a contract file that the code asks for, with what is said above them. @type {(text: string, named: string) => string} */
export function requestsIn(text, named) {
  const all = text.matchAll(/(?: {2}\/\*\*(?:(?!\*\/)[^])*\*\/\n)?^ {2}(\w+): \{\n[^]*?^ {2}\},\n/gm)
  return [...all].flatMap(([block, name]) => (named.includes(`'${String(name)}'`) ? [block] : [])).join('')
}
