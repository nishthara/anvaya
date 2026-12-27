import { plain } from '../untrusted.js'
import { count } from './left.js'
import { rupees } from './money.js'
import { settings } from './settings.js'

/** How we find our own comment again. */
export const MARKER = '<!-- integrate-it-ai -->'
const MOST = 20
const MOST_REMARKS = 5
const MOST_LETTERS = 60_000

/**
 * @typedef {import('./round.js').State} State
 * @typedef {import('./tried.js').Tried} Tried
 * @typedef {State['before'][number]} Round
 */

/** @param {Round['state']} state */
const hasSomething = ({ usable, changes }) => usable && Object.keys(changes).length > 0

/**
 * The last one, because it has the most screens, and what is wrong with one of them is told of that one. Only when
 * nothing plays there any more, and something did before, it is the last one that played.
 * @type {(rounds: Round[]) => Round | null} */
export function bestRound(rounds) {
  const some = rounds.filter(({ state }) => hasSomething(state))
  const isPlayed = (/** @type {Round} */ { tried }) => (tried?.played ?? 0) > 0
  const last = some.at(-1) ?? null
  return last?.tried?.isChecked && !isPlayed(last) ? (some.findLast(isPlayed) ?? last) : last
}

/**
 * @typedef {{ commit: string, branch: string, spared?: string[] }} Pushed `spared` are branches that we may not replace
 * What a model, a design or a program said goes through `plain`, so nobody is called and nothing opens.
 * @typedef {{ remarks: import('./remarks.js').Remark[] | null, isWhole: boolean }} Backend
 * @typedef {{ run: number, isExact: boolean }} Paid what this run paid, in rupees, as GitHub has it
 * @typedef {{ screens: State['screens'], left: string[], refused?: string[], empty: string[] }} Progress how far each screen is
 * @param {{ repository: string, pushed: Pushed | null, best: Round | null, last: State | null, backend?: Backend | null, why?: string, paid?: Paid | null, progress?: Progress | null }} all
 *   `why` says, in our own words, why a round that gave something isn't in a branch
 */
export function commentFor({ repository, pushed, best, last, backend = null, why = '', paid = null, progress = null }) {
  const design = last ? aboutDesign({ repository, pushed, best, last, why, progress }) : []
  const parts = [MARKER, ...design, ...(backend ? aboutBackend(backend) : []), ...aboutMoney(paid)]
  return parts.join('\n\n').slice(0, MOST_LETTERS) + '\n'
}

/** @param {{ repository: string, pushed: Pushed | null, best: Round | null, last: State, why: string, progress: Progress | null }} all */
function aboutDesign({ repository, pushed, best, last, why, progress }) {
  const address = `https://github.com/${repository}`
  const from = last.sha.slice(0, 7)
  const what = pushed
    ? `A model connected the screens at ${from} to the backend. Its work is in [\`${pushed.branch}\`](${address}/tree/${pushed.branch}): see [what it changed](${address}/commit/${pushed.commit}). Nothing was merged, and this pull request is as it was. The owners decide.${(pushed.spared ?? []).map((name) => ` Somebody works with \`${name}\`, so it was left alone.`).join('')}`
    : `${why || `No model could connect the screens at ${from}.`} This pull request is as it was.`
  const problems = best ? (best.tried?.problems ?? []) : last.problems
  return [
    '## integrate-it: connected by a model',
    what,
    ...(progress ? aboutScreens(progress, last.calls.length) : []),
    ...played(best?.tried ?? null),
    ...listed('What went wrong', problems),
    ...listed('What the model says the backend lacks', best?.state.needs ?? []),
    asked(last.calls),
  ]
}

/** @param {Progress} progress @param {number} questions how many this run asked */
function aboutScreens({ screens, left, refused = [], empty }, questions) {
  const namesOf = (/** @type {string[]} */ states) =>
    Object.entries(screens).flatMap(([name, { is }]) => (states.includes(is) ? [name] : []))
  const list = (/** @type {string} */ title, /** @type {string[]} */ names) =>
    names.length === 0 ? [] : [`- ${title}: ${names.map(plain).join(', ')}`]
  const untried = namesOf(['asked'])
  const open = left.filter((name) => !untried.includes(name))
  const lines = [
    ...list('Connected', namesOf(['done'])),
    ...list('Connected, but nobody could try it', untried),
    ...list('Given up, after enough tries', namesOf(['given_up'])),
    ...list('Not finished', open),
    ...list('Nothing to connect, because nothing on it does anything', empty),
  ]
  const gone = refused.length > 0 ? [GONE] : []
  return [`### The screens\n\n${lines.join('\n')}`, howMany(questions, open.length, untried.length), ...gone]
}
const GONE =
  'Some files were taken out again after they were played, because the types or the rules for code refused them. There the design is as it was drawn.'

/** Each open screen takes one at least, and most need no second. @type {(asked: number, open: number, untried: number) => string} */
function howMany(asked, open, untried) {
  const questions = (/** @type {number} */ n) => (n === 1 ? '1 question' : `${String(n)} questions`)
  const inARun = settings.rounds * settings.questionsInARound
  const next =
    open === 0
      ? `None are left.${untried === 0 ? '' : ' Somebody still has to try what nobody could.'}`
      : `At least ${questions(open)} ${open === 1 ? 'is' : 'are'} left, and one more for each answer that has to be mended. A run asks at most ${String(inARun)}.`
  const how =
    open + untried === 0
      ? ''
      : ' To go on, start "Integrate with a model" by hand, with the number of this pull request.'
  return `This run asked ${questions(asked)}. ${next}${how}`
}

/** @param {Backend} backend */
function aboutBackend({ remarks, isWhole }) {
  const about =
    'A model compared the backend part with our written rules. It only advises: it approves nothing, blocks nothing and changes nothing. A person still has to read the code.'
  const said =
    remarks === null
      ? 'Its answer could not be used this time.'
      : remarks.length === 0
        ? 'It has no remarks, which doesn’t mean that all is well.'
        : remarks
            .slice(0, MOST_REMARKS)
            .map(
              ({ file, line, rule, why }) =>
                `- ${place(file)}, line ${String(Number(line))}: ${plain(why)} The rule: ${plain(rule)}`,
            )
            .join('\n')
  const part = isWhole ? [] : ['The change is long, and it read only the first part.']
  return ['## The backend part: advice only', about, said, ...part]
}

/** @param {Paid | null} paid */
const aboutMoney = (paid) =>
  paid && paid.run > 0
    ? [
        `This run cost ${paid.isExact ? 'about' : 'at most'} ${rupees(paid.run)} at Token Factory, by list price before tax.`,
      ]
    : []

/** @param {string} file */
const place = (file) => `\`${String(file).replaceAll(/[^\w./-]/g, '')}\``

/** @param {Tried | null} tried */
function played(tried) {
  if (!tried) return ['It was never played, so nobody knows whether it works.']
  if (tried.flows.length === 0) return ['It was not played, because the types or the rules for code are not right yet.']
  const lines = tried.flows.map(({ name, ok, stopped }) =>
    ok
      ? `- ${plain(name)}: works`
      : `- ${plain(name)}: ${stopped === undefined ? 'was not played' : `stops at ${plain(stopped)}`}`,
  )
  return [`### What works\n\n${lines.join('\n')}`]
}

/** @type {(title: string, all: string[]) => string[]} */
function listed(title, all) {
  const lines = all.map(plain).filter((line) => line !== '')
  if (lines.length === 0) return []
  const more = lines.length > MOST ? [`- and ${String(lines.length - MOST)} more`] : []
  return [`### ${title}\n\n${[...lines.slice(0, MOST).map((line) => `- ${line}`), ...more].join('\n')}`]
}

/** @param {State['calls']} calls */
function asked(calls) {
  if (calls.length === 0) return 'No model was asked.'
  const lines = calls.map(
    ({ round, screen, model, result, tokensIn, tokensOut, seconds }) =>
      `| ${String(count(round))} | ${plain(screen)} | ${plain(model)} | ${plain(result)} | ${String(count(tokensIn))} | ${String(count(tokensOut))} | ${String(count(seconds))} s |`,
  )
  const table = [
    '| Round | Screen | Model | Answer | Tokens read | Tokens written | Time |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ]
  return `<details><summary>What was asked</summary>\n\n${[...table, ...lines].join('\n')}\n\n</details>`
}
