import { readdir, readFile } from 'node:fs/promises'
import { matchesGlob } from 'node:path'
import { expect, it } from 'vitest'
import config from '../../vitest.browser.config'
import {
  ByLengthInABrowser,
  dealForBrowser,
  LONGEST_IN_A_BROWSER,
  secondsInABrowser,
} from '../support/dealt-in-a-browser'
import { envOf, inside, jobsOf, listIn, readWorkflow, stepsOf, textOf, words, workflowNames } from '../support/workflow'
import type { Settings } from '../support/workflow'

const FILE = 'browser.yml'
const FOLDER = new URL('../browser/', import.meta.url)
const parts = async () => inside(inside((await readWorkflow(FILE)).jobs).parts)
const count = async () => listIn(inside(inside((await parts()).strategy).matrix).part).length
const allFiles = async () => (await readdir(FOLDER)).filter((name) => name.endsWith('.test.ts'))
const plays = ({ run }: Settings) => words(run).includes('npm run test:browser')
const readFileOf = (name: string) => readFile(new URL(name, FOLDER), 'utf8')

/** The three ways the parts are played: with a pull request, and twice in the full regression. */
const RUNS: [string, Record<string, string>][] = [
  ['a pull request', {}],
  ['the full regression', { every: 'true' }],
  ['the full regression, in the lamp', { every: 'true', design: 'web-lamp' }],
]
const LAMP = RUNS[2]?.[1] ?? {}
/** What a step of the parts knows then. */
const knownIn = async (inputs: Record<string, string>) => {
  const step = stepsOf(await parts()).find(plays)
  return envOf(step ?? {}, { event: 'push', secret: () => '', inputs })
}
const playedIn = async (inputs: Record<string, string>) => {
  const { LEAVE_OUT = '' } = await knownIn(inputs)
  return (await allFiles()).filter((name) => !matchesGlob(`tests/browser/${name}`, LEAVE_OUT))
}

it('the browser tests are in one place, for pull requests, for the night and for a release', async () => {
  const texts = await Promise.all((await workflowNames()).map(async (name) => ({ name, text: await textOf(name) })))
  // The checks of a pull request open what may go online, and nothing else.
  const runs = texts.filter(({ text }) => /test:browser(?! -- goes-online$)/m.test(text)).map(({ name }) => name)
  expect(runs).toEqual([FILE])
  const { browser, lamp } = inside((await readWorkflow('full-regression.yml')).jobs)
  const uses = `./.github/workflows/${FILE}`
  expect(browser).toEqual({ uses, with: { every: 'true' } })
  expect(lamp).toEqual({ uses, with: LAMP })
})

it('every pull request plays grey, and only a change to our texts leaves it out', async () => {
  const { on, concurrency } = await readWorkflow(FILE)
  expect(Object.keys(inside(on)).toSorted()).toEqual(['pull_request', 'workflow_call'])
  expect(inside(on).pull_request).toEqual({
    branches: ['main'],
    'paths-ignore': ['docs/**.md', 'README.md', 'SPEC.md'],
  })
  // A newer push ends the older run. A release has no pull request, and nothing may end its run: not even the lamp's.
  expect(concurrency).toEqual({
    group: 'browser-${{ inputs.design }}-${{ github.event.pull_request.number || github.run_id }}',
    'cancel-in-progress': 'true',
  })
  // Whoever leaves texts out must be sure that no test reads them.
  for (const name of await allFiles())
    expect(await readFileOf(name), name).not.toMatch(/\bdocs\/[\w/]+\.md['"`]|(?:README|SPEC)\.md/)
})

it('it can be anybody’s code, so it may only read, and gets nothing that is ours', async () => {
  const text = await textOf(FILE)
  expect(text).not.toMatch(
    /pull_request_target|secrets|environment:|inherit|vars\.|github\.token|head_ref|\.title|\.body/,
  )
  const workflow = await readWorkflow(FILE)
  expect(workflow.permissions).toEqual({ contents: 'read' })
  for (const job of jobsOf(workflow)) {
    expect(job.permissions).toBeUndefined()
    const [checkout] = stepsOf(job)
    expect(inside(checkout?.with)).toEqual({ 'persist-credentials': 'false' })
  }
})

it('it runs every part, and each ends by itself before GitHub ends it', async () => {
  const job = await parts()
  const all = listIn(inside(inside(job.strategy).matrix).part)
  expect(all.length).toBeGreaterThan(3)
  expect(all).toEqual(all.map((_part, i) => String(i + 1)))
  expect(words(job.name)).toBe(`in a real browser \${{ matrix.part }} of ${String(all.length)}`)
  expect(inside(job.strategy)['fail-fast']).toBe('false')
  for (const one of jobsOf(await readWorkflow(FILE))) {
    const minutes = stepsOf(one).map((step) => Number(step['timeout-minutes'] ?? 0))
    // Stopped with its job, a part could not keep its log. The rest is getting the code and its packages.
    expect(Number(one['timeout-minutes'])).toBeGreaterThanOrEqual(minutes.reduce((a, b) => a + b) + 2)
    expect(Number(one['timeout-minutes'])).toBeLessThanOrEqual(18)
  }
  expect(config.test?.sequence?.sequencer).toBe(ByLengthInABrowser)
})

it('only a red part keeps its log and pictures, and only for a few days', async () => {
  const keeps = jobsOf(await readWorkflow(FILE)).map((job) =>
    stepsOf(job).filter(({ uses }) => words(uses).startsWith('actions/upload-artifact@')),
  )
  expect(keeps.map((steps) => steps.length)).toEqual([1, 1])
  for (const step of keeps.flat()) {
    expect(step.if).toBe('failure()')
    expect(Number(inside(step.with)['retention-days'])).toBeLessThanOrEqual(5)
  }
  // Under the same name, one part would take the place of another.
  expect(keeps.flat().map((step) => inside(step.with).name)).toEqual([
    "${{ inputs.design || 'browser' }}-${{ matrix.part }}",
    'browser-lamp',
  ])
})

it('grey is in every pull request, and the full regression plays every file, in the lamp too', async () => {
  const [ofAPull = [], ofGrey = [], ofTheLamp = []] = await Promise.all(RUNS.map(([, inputs]) => playedIn(inputs)))
  const all = await allFiles()
  const isOfTheLamp = (name: string) => name.startsWith('lamp-')
  // What may go online, a pull request already plays among its checks.
  expect(ofAPull).toEqual(all.filter((name) => !isOfTheLamp(name) && name !== 'goes-online.test.ts'))
  expect(ofGrey).toEqual(all.filter((name) => !isOfTheLamp(name)))
  // Whatever opens the design that DESIGN names, so a new file comes to it by itself. The rest shows no design, or says which.
  const takesDesign = async (name: string) =>
    /from '\.\/support\/(?:two-phones|family-week-played)'/.test(await readFileOf(name))
  const takers = await Promise.all(all.map(async (name) => isOfTheLamp(name) || (await takesDesign(name))))
  expect(ofTheLamp).toEqual(all.filter((_name, i) => takers[i]))
  expect(await Promise.all(RUNS.map(async ([, inputs]) => (await knownIn(inputs)).DESIGN))).toEqual([
    ...['web-grey', 'web-grey', 'web-lamp'],
  ])
})

/** The rest of the lamp is grey's pages in other colours, and waits for the night. */
it('a pull request plays every page that the lamp has of its own, in the lamp', async () => {
  const lamp = inside(inside((await readWorkflow(FILE)).jobs).lamp)
  // The full regression plays them all.
  expect(lamp.if).toBe('${{ !inputs.every }}')
  const step = stepsOf(lamp).find(plays)
  expect(inside(step?.env).DESIGN).toBe('web-lamp')
  const asked = words(step?.run).match(/tests\/browser\/[\w-]+/g) ?? []
  const all = (await allFiles()).map((name) => `tests/browser/${name}`)
  for (const one of asked)
    expect(
      all.filter((path) => path.startsWith(one)),
      one,
    ).not.toEqual([])
  const played = all.filter((path) => asked.some((one) => path.startsWith(one)))
  const must = ['lamp-attacks', 'home-stays-put', 'a-childs-shelf', 'in-a-childs-hand', 'a-face', 'puppets']
  expect(played).toEqual(expect.arrayContaining(must.map((name) => `tests/browser/${name}.test.ts`)))
  // One machine is enough: no longer than one part of grey.
  const lengthOf = (names: string[]) => names.reduce((sum, name) => sum + secondsInABrowser(name), 0)
  expect(lengthOf(played)).toBeLessThan(lengthOf(await playedIn({})) / (await count()))
})

it.each(RUNS)('every file of %s is in exactly one part, and all parts are about as long', async (_which, inputs) => {
  const names = await playedIn(inputs)
  const dealt = dealForBrowser(names, await count())
  expect(dealt.flat().toSorted()).toEqual(names.toSorted())
  const seconds = dealt.map((part) => part.reduce((sum, name) => sum + secondsInABrowser(name), 0))
  expect(Math.max(...seconds) - Math.min(...seconds)).toBeLessThan(30)
})

it('the longest are still called so, and are not together', async () => {
  const names = await allFiles()
  expect(names).toEqual(expect.arrayContaining(LONGEST_IN_A_BROWSER))
  const first = LONGEST_IN_A_BROWSER.slice(0, await count())
  for (const part of dealForBrowser(names, await count()))
    expect(part.filter((name) => first.includes(name))).toHaveLength(1)
})

/** So that a new test of the lamp doesn't come to every pull request unseen, or one of grey stay out of it. */
it('a test that plays the lamp says so in its name', async () => {
  for (const name of await allFiles()) {
    const text = await readFileOf(name)
    expect(text.includes("env.DESIGN = 'web-lamp'"), name).toBe(name.startsWith('lamp-'))
  }
})
