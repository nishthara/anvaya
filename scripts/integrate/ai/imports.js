import { posix } from 'node:path'

const FROM = /(?:\bfrom|\bimport)\s*(["'])(\.[^"']*)\1/g
const ENDS = ['', '.tsx', '.ts', '/index.tsx', '/index.ts']

/**
 * The files that a file imports by a relative path, as far as we have them.
 * @param {string} path @param {Record<string, string>} files
 */
export const importsOf = (path, files) =>
  [...(files[path] ?? '').matchAll(FROM)].flatMap(([, , from = '']) => {
    const target = posix.join(posix.dirname(path), from)
    return ENDS.map((end) => target + end).filter((one) => /\.(?:tsx?|css)$/.test(one) && Object.hasOwn(files, one))
  })

/**
 * Some files and everything they need, the nearest first.
 * @param {string[]} paths @param {Record<string, string>} files
 */
export function withImports(paths, files) {
  const all = new Set(paths)
  // A set also gives what is added to it meanwhile.
  for (const path of all) for (const one of importsOf(path, files)) all.add(one)
  return [...all]
}
