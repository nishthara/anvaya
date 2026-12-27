import { readdir, readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import config from '../../vitest.browser.config'
import {
  ByLengthInABrowser,
  dealForBrowser,
  LONGEST_IN_A_BROWSER,
  secondsInABrowser,
} from '../support/dealt-in-a-browser'
import { inside, listIn, readWorkflow, stepsOf, textOf, words, workflowNames } from '../support/workflow'

const FILE = 'browser.yml'
const FOLDER = new URL('../browser/', import.meta.url)
const parts = async () => inside(inside((await readWorkflow(FILE)).jobs).parts)
const count = async () => listIn(inside(inside((await parts()).strategy).matrix).part).length
const allFiles = async () => (await readdir(FOLDER)).filter((name) => name.endsWith('.test.ts'))
/** Another design, and what a pull request already plays among its checks. */
const isGrey = (name: string) => !name.startsWith('lamp-') && name !== 'goes-online.test.ts'

it('the browser tests are in one place, for pull requests, for the night and for a release', async () => {
  const texts = await Promise.all((await workflowNames()).map(async (name) => ({ name, text: await textOf(name) })))
  // The checks of a pull request open what may go online, and nothing else.
  const runs = texts.filter(({ text }) => /test:browser(?! -- goes-online$)/m.test(text)).map(({ name }) => name)
  expect(runs).toEqual([FILE])
  expect(inside(inside((await readWorkflow('full-regression.yml')).jobs).browser)).toEqual({
    uses: `./.github/workflows/${FILE}`,
    with: { every: 'true' },
  })
})

it('every pull request plays grey, and only a change to our texts leaves it out', async () => {
  const { on, concurrency } = await readWorkflow(FILE)
  expect(Object.keys(inside(on)).toSorted()).toEqual(['pull_request', 'workflow_call'])
  expect(inside(on).pull_request).toEqual({
    branches: ['main'],
    'paths-ignore': ['docs/**.md', 'README.md', 'SPEC.md'],
  })
  // A newer push ends the older run. A release has no pull request, and nothing may end its run.
  expect(concurrency).toEqual({
    group: 'browser-${{ github.event.pull_request.number || github.run_id }}',
    'cancel-in-progress': 'true',
  })
  // Whoever leaves texts out must be sure that no test reads them.
  for (const name of await allFiles())
    expect(await readFile(new URL(name, FOLDER), 'utf8'), name).not.toMatch(
      /\bdocs\/[\w/]+\.md['"`]|(?:README|SPEC)\.md/,
    )
})

it('it can be anybody’s code, so it may only read, and gets nothing that is ours', async () => {
  const text = await textOf(FILE)
  expect(text).not.toMatch(
    /pull_request_target|secrets|environment:|inherit|vars\.|github\.token|head_ref|\.title|\.body/,
  )
  expect((await readWorkflow(FILE)).permissions).toEqual({ contents: 'read' })
  const job = await parts()
  expect(job.permissions).toBeUndefined()
  const [checkout] = stepsOf(job)
  expect(inside(checkout?.with)).toEqual({ 'persist-credentials': 'false' })
})

it('it runs every part, and each ends by itself before GitHub ends it', async () => {
  const job = await parts()
  const all = listIn(inside(inside(job.strategy).matrix).part)
  expect(all.length).toBeGreaterThan(3)
  expect(all).toEqual(all.map((_part, i) => String(i + 1)))
  expect(words(job.name)).toBe(`in a real browser \${{ matrix.part }} of ${String(all.length)}`)
  expect(inside(job.strategy)['fail-fast']).toBe('false')
  const minutes = stepsOf(job).map((step) => Number(step['timeout-minutes'] ?? 0))
  // Stopped with its job, a part could not keep its log. The rest is getting the code and its packages.
  expect(Number(job['timeout-minutes'])).toBeGreaterThanOrEqual(minutes.reduce((a, b) => a + b) + 2)
  expect(Number(job['timeout-minutes'])).toBeLessThanOrEqual(18)
  expect(config.test?.sequence?.sequencer).toBe(ByLengthInABrowser)
})

it('only a red part keeps its log and pictures, and only for a few days', async () => {
  const keeps = stepsOf(await parts()).filter(({ uses }) => words(uses).startsWith('actions/upload-artifact@'))
  expect(keeps).toHaveLength(1)
  expect(keeps[0]?.if).toBe('failure()')
  const how = inside(keeps[0]?.with)
  expect(how.name).toBe('browser-${{ matrix.part }}')
  expect(Number(how['retention-days'])).toBeLessThanOrEqual(5)
})

it.each([
  ['all', () => true],
  ['grey', isGrey],
])('every file of %s is in exactly one part, and all parts are about as long', async (_which, belongs) => {
  const names = (await allFiles()).filter(belongs)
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
    const text = await readFile(new URL(name, FOLDER), 'utf8')
    expect(text.includes("env.DESIGN = 'web-lamp'"), name).toBe(name.startsWith('lamp-'))
  }
})
