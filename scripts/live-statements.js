import { createHash } from 'node:crypto'

/**
 * A statement's name in the notes of a live test: a hash, which anybody who has this repository can look up. So those
 * notes are locked. Postgres keeps a
 * statement with a number in place of each value in it, so values are left out, and both have the same name.
 * `npm run which-statement` says which statement of ours it is.
 */
const VALUES = /'(?:[^']|'')*'|\$\d+|\b\d+(?:\.\d+)?\b|\b(?:true|false|null)\b/gi
/** @type {Map<string, string>} */
const names = new Map()

/** @param {string} text */
export function nameOf(text) {
  const known = names.get(text)
  if (known) return known
  const same = text
    .replace(VALUES, '?')
    .replace(/\bextract\(\s*\w+(?=\s+from\b)/gi, 'extract(?')
    .replace(/-\s*\?/g, '?')
    .replace(/\s+/g, ' ')
    .replace(/^ | ?;? ?$/g, '')
  const name = createHash('sha256').update(same).digest('hex').slice(0, 10)
  names.set(text, name)
  return name
}

/** How many are told at the end: by all their time, and by their longest answer. */
const MOST = 15
const LONGEST = 5

/** @typedef {{ name: string, length: number, times: number, seconds: number, longest: number, rows: number }} Asked */

/** What the backend asks and how long the answers take, the way there and back included. @param {() => number} clock */
export function createTally(clock) {
  /** @type {Map<string, Asked>} */
  const all = new Map()
  /** When the transaction of each connection began. @type {WeakMap<object, number>} */
  const open = new WeakMap()
  /** @type {Set<{ on: object, text: string, at: number }>} */
  const running = new Set()
  const since = (/** @type {number} */ at) => (clock() - at) / 1000

  return {
    /** @param {object} on the connection @param {string} text @returns {(rows?: number | null) => void} for its end */
    begin(on, text) {
      const one = { on, text, at: clock() }
      running.add(one)
      if (text === 'begin') open.set(on, one.at)
      return (rows) => {
        if (!running.delete(one)) return
        if (text === 'commit' || text === 'rollback') open.delete(on)
        const took = since(one.at)
        const name = nameOf(text)
        const so = all.get(name) ?? { name, length: text.length, times: 0, seconds: 0, longest: 0, rows: 0 }
        so.times += 1
        so.seconds += took
        so.longest = Math.max(so.longest, took)
        so.rows += rows ?? 0
        all.set(name, so)
      }
    },
    /** What has no answer yet. */
    now: () =>
      [...running].map(({ on, text, at }) => {
        const began = open.get(on)
        const isOpen = began === undefined ? null : since(began)
        return { name: nameOf(text), length: text.length, seconds: since(at), open: isOpen }
      }),
    most() {
      const told = [...all.values()].toSorted((a, b) => b.seconds - a.seconds)
      const slow = told.slice(MOST).toSorted((a, b) => b.longest - a.longest)
      return [...told.slice(0, MOST), ...slow.slice(0, LONGEST)]
    },
  }
}
