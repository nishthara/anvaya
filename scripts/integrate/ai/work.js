import { findReading } from './design.js'
import { planFor } from './plan.js'
import { leftOf, settle } from './progress.js'
import { keptOf, recordIn } from './record.js'
import { problemsWith } from './rules.js'

/** @import { Design, State } from './round.js' */
/** @import { Plan } from './plan.js' */
/** @typedef {ReturnType<typeof import('./git.js').openRepository>} Repository */

const NOTHING = { screens: {}, changes: {} }

/** @param {Repository} repository @param {{ main: string, together: string, design: Design }} commits @returns {Plan} */
export const planOf = (repository, { main, together, design }) =>
  planFor({
    design,
    files: findReading(repository, together),
    changed: repository.changed(main, together, [...design.folders, ...design.joins]),
  })

/**
 * What an earlier run did for the screens that are still as they were.
 * @param {Repository} repository @param {string} sha its commit, or nothing @param {{ design: Design, plan: Plan }} now
 * @returns {Pick<State, 'screens' | 'changes'>}
 */
export function begunWith(repository, sha, { design, plan }) {
  if (sha === '') return NOTHING
  repository.fetch(sha)
  const { message, parent } = repository.about(sha)
  const record = recordIn(message)
  if (!record) return NOTHING
  const paths = repository.changed(parent, sha, [...design.folders, ...design.joins])
  const changes = Object.fromEntries(paths.map((path) => [path, repository.read(sha, path)]))
  // These rules may be newer than that commit.
  const { files, folders, joins, others } = design
  const isFine = problemsWith({ before: files, after: changes, folders, joins, others }).length === 0
  return isFine ? keptOf({ screens: record.screens, changes }, plan.parts, files) : NOTHING
}

/**
 * What a run ends with: the files of its best round without those that a check refuses, and how far each screen is.
 * @param {State['before'][number]} best @param {State} last @param {{ design: Design, plan: Plan }} now
 */
export function endOf({ state, tried }, last, { design, plan }) {
  const end = settle(state, tried?.problems ?? null, plan.parts, design.files, { isEnd: true })
  // A later round may have tried more, although it came less far.
  const screens = Object.fromEntries(
    Object.entries({ ...last.screens, ...end.screens }).map(([name, one]) => {
      const isMissing = !Object.hasOwn(end.screens, name)
      const tries = Math.max(one.tries, last.screens[name]?.tries ?? 0)
      return [name, { ...one, tries, ...(isMissing ? { wrote: [], is: missingIs(one) } : {}) }]
    }),
  )
  const refused = Object.keys(state.changes).filter((path) => !Object.hasOwn(end.changes, path))
  return { changes: end.changes, screens, refused, left: leftOf(plan.parts, screens) }
}

/** @param {import('./progress.js').Progress} one */
const missingIs = ({ is }) => (is === 'given_up' ? 'given_up' : 'mend')
