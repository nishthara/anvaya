import { withImports } from './imports.js'
import { likeIn, rootsIn, stepsIn, wordsOf } from './screens.js'
import { settings } from './settings.js'

/** A screen of the plain design, with what connects it. @typedef {import('./screens.js').Known & { hooks: string[], flows: string[] }} Example */

const HOOK = /\buse[A-Z]\w*/g
const ASKS = /\bcall\('(\w+)'/g
/** What a flow imports further away is about something else. */
const NEAREST = 12

/** Each hook, with what is said above it, and the files that make it. @param {string} text the one file of hooks */
export function hooksIn(text) {
  const from = new Map(
    [...text.matchAll(/^import \{([^}]*)\} from '\.\/([^']+)'/gm)].flatMap(([, names = '', file = '']) =>
      names.split(',').map((name) => /** @type {const} */ ([name.trim(), `${settings.reads.flows}${file}.ts`])),
    ),
  )
  const blocks = text.split(/^(?=\/\*\*|export )/m)
  return new Map(
    blocks.flatMap((block, i) => {
      const name = /^export (?:const|function) (use\w+)/.exec(block)?.[1]
      if (name === undefined) return []
      const above = blocks[i - 1]?.startsWith('/**') === true ? blocks[i - 1] : ''
      const files = [...block.matchAll(/\bcreate\w+/g)].flatMap(([one]) => from.get(one) ?? [])
      return [/** @type {const} */ ([name, { block: `${above ?? ''}${block}`.trim(), files }])]
    }),
  )
}

/** @param {Record<string, string>} files all there is to read, the plain design and the flows among it */
export function readPlainDesign(files) {
  const { example, hooks } = settings.reads
  const known = hooksIn(files[hooks] ?? '')
  const plain = Object.fromEntries(Object.entries(files).filter(([path]) => path.startsWith(example)))
  const examples = rootsIn(plain).map((path) => {
    const own = files[path] ?? ''
    const used = [...new Set([...own.matchAll(HOOK)].map(([name]) => name))].filter((name) => known.has(name))
    const flows = [...new Set(used.flatMap((name) => known.get(name)?.files ?? []))]
    const near = withImports(flows, files).slice(0, NEAREST)
    const asks = near.flatMap((one) => [...(files[one] ?? '').matchAll(ASKS)].map(([, name = '']) => name))
    return {
      ...{ path, words: wordsOf(path), hooks: used, flows },
      ...{ steps: [...new Set(stepsIn(own))], requests: new Set(asks) },
    }
  })
  return { likeOf: likeIn(examples), blockOf: (/** @type {string} */ hook) => known.get(hook)?.block ?? '' }
}
