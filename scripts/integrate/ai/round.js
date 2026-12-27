import { applyAnswer, readAnswer } from './answer.js'
import { roomOf } from './plan.js'
import { nextOf } from './progress.js'
import { messagesFor } from './prompt.js'
import { readingFor, readingToJoin } from './reading.js'
import { problemsWith } from './rules.js'
import { settings } from './settings.js'

/** @import { Tried } from './tried.js' */
/** @import { Part, Plan } from './plan.js' */

/**
 * What goes from job to job. `before` has the rounds that were played. `changes` is everything that differs from the pull request, as whole files.
 * @typedef {{ round: number, model: string, screen: string, result: string, tokensIn?: number, tokensOut?: number, seconds?: number }} AskedOnce
 * @typedef {{
 *   number: number, sha: string, round: number, usable: boolean, calls: AskedOnce[], screens: import('./progress.js').AllProgress,
 *   changes: Record<string, string>, needs: string[], problems: string[], before: { state: Omit<State, 'before'>, tried: Tried | null }[],
 * }} State
 * @typedef {{ files: Record<string, string>, others: string[], folders: string[], joins: string[] }} Design
 * @typedef {{ asker: import('./asker.js').Asker, design: Design, plan: Plan }} Around
 */

/** @type {(number: number, sha: string) => State} */
export const newState = (number, sha) => ({
  ...{ number, sha, round: 0, usable: false, calls: [], screens: {}, changes: {}, needs: [], problems: [], before: [] },
})

/** Then a screen may be right as it is. */
const USES_FLOWS = /from '[./]+\/flows(?:\/|')/
/** After as many in a row that nobody answered, the others wouldn't be answered either. */
const SILENT_MAX = 2

/** How often each screen was asked about in this run. @param {State} state @returns {Record<string, number>} */
export function triesNow({ calls }) {
  /** @type {Record<string, number>} */
  const tries = {}
  for (const { screen } of calls) tries[screen] = (tries[screen] ?? 0) + 1
  return tries
}

/**
 * One round: a few questions, each about one screen. One that fails says nothing about the others.
 * @param {Around & { state: State }} needs
 * @returns {Promise<State>}
 */
export async function askRound({ state, ...around }) {
  let now = { ...state, round: state.round + 1, problems: /** @type {string[]} */ ([]) }
  const before = state.calls.length
  let silent = 0
  while (now.calls.length - before < settings.questionsInARound && silent < SILENT_MAX) {
    const part = nextOf(around.plan.parts, now.screens, triesNow(now))
    if (part === null) break
    const { next, isAnswered, isStopped } = await askAbout(part, now, around)
    now = next
    if (isStopped) break
    silent = isAnswered ? 0 : silent + 1
  }
  if (silent >= SILENT_MAX) now.problems.push('No model answered, so no more was asked in this round.')
  const isNew = JSON.stringify(now.changes) !== JSON.stringify(state.changes)
  // What an earlier run did may have to go on top of a new commit, without any question.
  return { ...now, usable: Object.keys(now.changes).length > 0 && (isNew || now.round === 1) }
}

/** @type {(part: Part, state: State, around: Around) => Promise<{ next: State, isAnswered: boolean, isStopped?: boolean | undefined }>} */
async function askAbout(part, state, { asker, design, plan }) {
  const { name, mark } = part
  const was = state.screens[name] ?? { is: 'mend', tries: 0, mark, wrote: [], trouble: [] }
  /** @type {(more: Partial<import('./progress.js').Progress>, rest?: Partial<State>) => State} */
  const put = (more, rest = {}) => ({ ...state, ...rest, screens: { ...state.screens, [name]: { ...was, ...more } } })

  const files = { ...design.files, ...state.changes }
  const messages = questionAbout(part, { files, plan, was })
  const letters = messages.reduce((sum, { content }) => sum + content.length, 0)
  if (letters > settings.size.promptLetters) {
    const trouble = [`It is too big for one question: ${String(letters)} letters.`]
    const { all } = settings.triesForAScreen
    return { next: put({ is: 'given_up', tries: all, trouble }), isAnswered: true }
  }

  // The second model has its turn when the first gave nothing useful.
  const model = asker.models[(triesNow(state)[name] ?? 0) % asker.models.length] ?? ''
  const said = await asker.ask({ model, messages })
  if (!said.ok && said.isStopped) {
    return { next: { ...state, problems: [...state.problems, said.why] }, isAnswered: false, isStopped: true }
  }
  // Nobody read the question, so that says nothing about the screen.
  const isRead = said.ok || said.tokensOut > 0
  const tries = was.tries + (isRead ? 1 : 0)
  const work = said.ok
    ? use(said.text, { asker, state, design, files, part })
    : { ok: /** @type {const} */ (false), problems: [`${said.why}.`] }
  const result = said.ok ? (work.ok ? 'usable' : 'broke a rule') : said.why
  const { tokensIn, tokensOut, seconds } = said
  const calls = [...state.calls, { round: state.round, model, screen: name, result, tokensIn, tokensOut, seconds }]
  if (!work.ok) {
    const is = tries >= settings.triesForAScreen.all ? 'given_up' : 'mend'
    const problems = [...state.problems, ...work.problems.map((problem) => `${name}: ${problem}`)]
    return {
      next: put({ is, tries, trouble: isRead ? work.problems : was.trouble }, { calls, problems }),
      isAnswered: isRead,
    }
  }
  const { changed, needs } = work
  const wrote = [...new Set([...was.wrote, ...Object.keys(changed)])]
  const problems = state.problems.filter((problem) => !problem.startsWith(`${name}: `))
  const allNeeds = [...new Set([...state.needs, ...needs])]
  const rest = { calls, changes: { ...state.changes, ...changed }, needs: allNeeds, problems }
  return { next: put({ is: 'asked', tries, wrote, trouble: [] }, rest), isAnswered: true }
}

/** @type {(part: Part, needs: { files: Record<string, string>, plan: Plan, was: import('./progress.js').Progress }) => { role: string, content: string }[]} */
function questionAbout(part, { files, plan, was }) {
  const mayChange = [...new Set([...part.owns, ...was.wrote])]
  const paths = [...new Set([...part.uses, ...mayChange])].filter((path) => Object.hasOwn(files, path))
  const own = paths.map((path) => ({ path, text: files[path] ?? '' }))
  const { example, isJoining = false } = part
  const reading = isJoining
    ? readingToJoin(plan.files, own)
    : readingFor({ files: plan.files, own, example, blockOf: plan.blockOf })
  return messagesFor({ own, mayChange, room: roomOf(part), reading, problems: was.trouble, isJoining })
}

/**
 * @typedef {{ ok: true, changed: Record<string, string>, needs: string[] } | { ok: false, problems: string[] }} Work
 * @type {(text: string, needs: { asker: import('./asker.js').Asker, state: State, design: Design, files: Record<string, string>, part: Part }) => Work}
 */
function use(text, { asker, state, design, files, part }) {
  // It never saw the key. But what it writes is public, so this costs nothing to be sure of.
  if (asker.hasKey(text)) return { ok: false, problems: ['The answer had something secret in it.'] }
  const mayBeEmpty = part.isJoining === true || part.uses.some((path) => USES_FLOWS.test(files[path] ?? ''))
  const answer = readAnswer(text, { mayBeEmpty })
  if (!answer.ok) return answer
  const { changed, problems } = applyAnswer(answer, files)
  if (problems.length > 0) return { ok: false, problems }
  const { folders, joins, others } = design
  const only = { files: [...part.owns, ...(state.screens[part.name]?.wrote ?? [])], folders: roomOf(part) }
  const there = Object.keys(files)
  const rest = Object.fromEntries(Object.entries(state.changes).filter(([path]) => !Object.hasOwn(changed, path)))
  const wrong = problemsWith({ before: design.files, after: changed, rest, there, folders, joins, others, only })
  return wrong.length > 0 ? { ok: false, problems: wrong } : { ok: true, changed, needs: answer.needs }
}
