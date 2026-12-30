import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { isEnough, redOnesBefore } from '../../scripts/release/live-tests-before.js'

type How = 'red' | 'green' | 'stopped' | 'not set up' | 'small and green' | 'small and red' | 'no live test'
const API = 'https://api.github.com/repos/nishthara/anvaya'
const GOING = 'Go through the journeys'
const LOG = `2026-12-29T11:05:46.7Z WRONG  Meera says yes to AI, and then takes it back (4.1, 11.11), 231 s, after 2 steps
2026-12-29T11:06:46.7Z well   Files of every kind (12.1), 80 s
2026-12-29T11:09:37.8Z WRONG  Files of an odd kind (12.1), 440 s, after 5 steps, at seePost: not_found`

beforeEach(() => {
  vi.stubEnv('GITHUB_API_URL', 'https://api.github.com')
  vi.stubEnv('GITHUB_REPOSITORY', 'nishthara/anvaya')
  vi.stubEnv('GITHUB_TOKEN', 'made-up')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const jobIn = (id: number, how: How) => {
  if (how === 'no live test') return { id, name: 'begin', steps: [] }
  const conclusion = { stopped: 'cancelled', 'not set up': 'skipped' }[how as string] ?? /red/.exec(how)?.[0]
  const step = { name: GOING, conclusion: conclusion === 'red' ? 'failure' : (conclusion ?? 'success') }
  return { id, name: how.startsWith('small') ? 'live-test / one family' : 'live-test / journeys', steps: [step] }
}

/** GitHub, with these runs, the newest first. By turns they are of a release and by hand. */
function github(hows: How[], broken?: RegExp) {
  const asked: string[] = []
  const runs = hows.map((how, n) => ({
    how,
    id: 100 + n,
    file: n % 2 === 0 ? 'release.yml' : 'live-test.yml',
    run_started_at: `2026-12-${String(29 - n)}T10:47:22Z`,
  }))
  vi.stubGlobal('fetch', (address: string) => {
    const path = address.replace(API, '')
    asked.push(path)
    if (broken?.test(path)) return Promise.resolve(Response.json({}, { status: 403 }))
    const [, file] = /workflows\/([\w-]+\.yml)\/runs/.exec(path) ?? []
    if (file) return Promise.resolve(Response.json({ workflow_runs: runs.filter((one) => one.file === file) }))
    if (path.endsWith('/logs')) return Promise.resolve(new Response(LOG))
    const run = runs.find(({ id }) => path.includes(`/runs/${String(id)}/jobs`))
    return Promise.resolve(Response.json({ jobs: run ? [jobIn(run.id, run.how)] : [] }))
  })
  return asked
}

it.each<[string, How[], boolean]>([
  ['three red ones', ['red', 'red', 'red'], true],
  ['more than three', ['red', 'red', 'red', 'red', 'green'], true],
  ['two red ones', ['red', 'red'], false],
  ['a green one among them', ['red', 'red', 'green', 'red', 'red'], false],
  ['a green one after them', ['green', 'red', 'red', 'red'], false],
  ['none at all', [], false],
  ['some that never began', ['not set up', 'red', 'stopped', 'red', 'no live test'], false],
  ['three, with some between that never began', ['not set up', 'red', 'stopped', 'red', 'no live test', 'red'], true],
  ['small ones between, which count neither way', ['small and green', 'red', 'small and red', 'red', 'red'], true],
  ['small ones only', ['small and red', 'small and red', 'small and red'], false],
])('the small one is enough after three red big ones on end: %s', async (_what, hows, enough) => {
  github(hows)
  expect(isEnough(await redOnesBefore())).toBe(enough)
})

it('names each run, and what went wrong in it, and nothing else of its log', async () => {
  const asked = github(['red', 'red', 'red', 'red'])
  const red = await redOnesBefore()
  expect(red).toHaveLength(3)
  expect(red[0]).toEqual({
    run: '100',
    when: '2026-12-29T10:47:22Z',
    wrong: ['Meera says yes to AI, and then takes it back', 'Files of an odd kind'],
  })
  // Only what was started by hand on main, so no pull request can make it up.
  for (const path of asked.filter((one) => one.includes('/workflows/')))
    expect(path).toContain('branch=main&event=workflow_dispatch&status=completed')
})

it('goes without the names when there is no log any more', async () => {
  github(['red', 'red', 'red'], /logs$/)
  expect((await redOnesBefore()).map(({ wrong }) => wrong)).toEqual([[], [], []])
})

it.each([/workflows\/live-test/, /workflows\/release/, /jobs/])(
  'doesn’t guess when GitHub won’t say: %s',
  async (broken) => {
    github(['red', 'red', 'red'], broken)
    await expect(redOnesBefore()).rejects.toThrow('GitHub answered 403')
  },
)
