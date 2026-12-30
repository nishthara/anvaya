import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { releaseOf } from '../support/releases-on-github'
import type { OnGitHub } from '../support/releases-on-github'
import { releasesHere, SLOW } from '../support/releasing'
import { temporaryFolders } from '../support/temporary'
import type { Asked } from '../support/workflow'

const DAY_MS = 86_400_000
const [PLAYED, SECOND] = [501, 502]
const FRONT = { 'teaser/index.html': '<h1>Hello</h1>' }
let number = 20

/** A run of Release as GitHub tells of it, and its live test, which ended so many days ago. */
function runOf(commit: string, daysAgo: number, { live = {}, ...more }: Record<string, unknown> = {}) {
  const at = new Date(Date.now() - daysAgo * DAY_MS).toISOString()
  const went = (name: string) => ({ name, conclusion: 'success', completed_at: at })
  return {
    ...{ event: 'workflow_dispatch', head_branch: 'main', head_sha: commit, path: '.github/workflows/release.yml' },
    jobs: [went('put together'), went('release'), { ...went('live-test / journeys'), ...(live as object) }],
    ...more,
  }
}
/** One that was deployed, with what else its record says. */
function releasedAs(version: string, commit: string, record: object) {
  const one = releaseOf(version, commit, { name: `${version}: live`, prerelease: false })
  Object.assign(one.assets[0]?.content ?? {}, record)
  return one
}

const newFolder = temporaryFolders()
it('is played when nobody can look, and that alone stops no release', async () => {
  const folder = await newFolder()
  const [GITHUB_OUTPUT, GITHUB_STEP_SUMMARY] = [join(folder, 'output'), join(folder, 'summary')]
  const env = { PATH: process.env.PATH, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, LAST: 'v0.1.0', LIVE_TEST: '' }
  execFileSync(process.execPath, ['scripts/release/same-app.js'], { env })
  expect(readFileSync(GITHUB_OUTPUT, 'utf8')).toBe('played-in=\nplayed-run=\n')
  expect(readFileSync(GITHUB_STEP_SUMMARY, 'utf8')).toContain('So this release plays it.')
})

describe('a release of the same app', () => {
  const { release, commits, history } = releasesHere()
  let played = ''

  beforeEach(() => {
    played = commits().wall
    history().git('reset', '--quiet', '--hard', played)
  })

  /** What GitHub knows after v0.1.0, whose live test went well a day ago unless something else is said. */
  const after = ({ live = 'went well', daysAgo = 1, run = {}, tag = played } = {}): Partial<OnGitHub> => ({
    releases: [releasedAs('v0.1.0', played, { live, run: PLAYED })],
    tags: { 'v0.1.0': tag },
    runs: { [PLAYED]: runOf(played, daysAgo, run) },
  })
  async function releases(files: Record<string, string>, known: Partial<OnGitHub>, more: Partial<Asked> = {}) {
    number += 1
    const sha = await history().merges(number, 'Something new', files)
    const went = await release({ sha, ...more }, known)
    return { ...went, sha, playedIn: went.ran['same-app']?.outputs['played-in'] }
  }

  it(
    'isn’t played again when only the front page and this rule changed, and says in which release it was',
    async () => {
      const files = {
        ...FRONT,
        '.github/workflows/release.yml': 'on: workflow_dispatch',
        'scripts/release/another.js': '',
        'docs/RELEASING.md': 'The same app needs no second live test',
        'tests/unit/of-the-app.test.ts': '',
      }
      const { isRed, ran, changes, summary, playedIn } = await releases(files, after())
      expect(isRed, JSON.stringify(ran)).toBe(false)
      expect([playedIn, ran['live-test']?.ran]).toEqual(['v0.1.0', false])
      // Deploy hears of no live test, so it refuses this one once families are here.
      expect(changes[2]?.sent).toMatchObject({ live: '', playedIn: 'v0.1.0' })
      expect(changes[4]?.sent.body).toContain('The live test was played in v0.1.0, and not again.')
      const said = summary.replaceAll('\\', '')
      expect(said).toContain(
        `| Live test on the testing place | not played again | Played in v0.1.0, and nothing of the app changed since, [look](https://github.com/nishthara/anvaya/actions/runs/${String(PLAYED)})`,
      )
      expect(said).toContain('| 15 of 15 | Played in v0.1.0')
      expect(said).toContain('- teaser/index.html')
      expect(said).not.toContain('60 journeys')
    },
    SLOW,
  )

  it.each<[string, Record<string, string>, Parameters<typeof after>[0]]>([
    ['something of the backend changed as well', { ...FRONT, 'api/src/y.ts': '' }, {}],
    ['the live test itself changed', { '.github/workflows/live-test.yml': 'on: push' }, {}],
    ['the last release had no live test', FRONT, { live: '' }],
    ['it is a minute more than 7 days ago', FRONT, { daysAgo: 7 + 1 / 1440 }],
    ['nobody knows when it was', FRONT, { run: { live: { completed_at: null } } }],
    ['it is said to be still to come', FRONT, { daysAgo: -1 }],
    ['it went wrong in that run', FRONT, { run: { live: { conclusion: 'failure' } } }],
    ['another kind of live test was played in that run', FRONT, { run: { live: { name: 'live-test / small' } } }],
    ['no run of Release made the last one', FRONT, { run: { event: 'push' } }],
    ['GitHub knows of no live test in that run', FRONT, { run: { jobs: null } }],
  ])(
    'is played when %s',
    async (_what, files, about) => {
      const { isRed, changes, playedIn, summary } = await releases(files, after(about))
      expect([isRed, playedIn]).toEqual([false, ''])
      expect(changes[2]?.sent).toMatchObject({ live: 'went well', playedIn: null })
      expect(summary).toContain('60 journeys')
    },
    SLOW,
  )

  it(
    'is played when something was moved out of the app',
    async () => {
      played = await history().merges(19, 'A page', { 'web/a-page.md': 'Many words that stay the same' })
      history().git('mv', 'web/a-page.md', 'docs/a-page.md')
      history().git('commit', '--quiet', '-m', 'Moved')
      const { playedIn, summary } = await releases({ 'docs/b.md': '' }, after())
      expect(playedIn).toBe('')
      expect(summary).toContain('60 journeys')
    },
    SLOW,
  )

  const RED: OnGitHub['liveTests'] = ['failure', 'failure', 'failure']
  it(
    'needs no small live test either, whatever went wrong before',
    async () => {
      const { isRed, ran, changes, playedIn, summary } = await releases(FRONT, { ...after(), liveTests: RED })
      expect([isRed, playedIn, ran['which-live-test']?.ran, ran['live-test']?.ran]).toEqual([
        ...[false, 'v0.1.0'],
        ...[false, false],
      ])
      expect(changes[2]?.sent).toMatchObject({ live: '', playedIn: 'v0.1.0' })
      expect(summary.toLowerCase()).not.toContain('small live test')
    },
    SLOW,
  )

  it.each<[string, Record<string, string>, Parameters<typeof after>[0]]>([
    ['the app changed', { 'api/src/z.ts': '' }, {}],
    ['only the small one was played last time', FRONT, { live: '', run: { live: { name: 'live-test / one family' } } }],
    ['a record says too much of a small one', FRONT, { run: { live: { name: 'live-test / one family' } } }],
  ])(
    'gets the small live test after three big ones went wrong, when %s',
    async (_what, files, about) => {
      const { isRed, ran, changes, playedIn, summary } = await releases(files, { ...after(about), liveTests: RED })
      expect([isRed, playedIn, ran['which-live-test']?.outputs.what]).toEqual([false, '', 'one family'])
      expect(changes[2]?.sent).toMatchObject({ live: '', playedIn: null })
      expect(summary).toContain('| Small live test on the testing place | went well')
    },
    SLOW,
  )

  it(
    'is played when every release needs a live test',
    async () => {
      const variable = (name: string) => (name === 'LIVE_TEST' ? 'required' : '')
      const { playedIn, changes } = await releases(FRONT, after(), { variable })
      expect([playedIn, changes[2]?.sent.live]).toEqual(['', 'went well'])
    },
    SLOW,
  )

  it(
    'counts from the release where it was really played, also after another one that only names it',
    async () => {
      const { sha } = await releases(FRONT, after())
      history().git('tag', 'v0.1.1', sha)
      const second = (live: string, daysAgo: number): Partial<OnGitHub> => ({
        releases: [
          releasedAs('v0.1.1', sha, { last: 'v0.1.0', playedIn: 'v0.1.0', run: SECOND }),
          releasedAs('v0.1.0', played, { live, run: PLAYED }),
        ],
        tags: { 'v0.1.0': played, 'v0.1.1': sha },
        runs: { [PLAYED]: runOf(played, daysAgo), [SECOND]: runOf(sha, 1) },
      })
      const third = await releases({ 'docs/API.md': 'More' }, second('went well', 6))
      expect([third.playedIn, third.changes[2]?.sent.playedIn]).toEqual(['v0.1.0', 'v0.1.0'])
      expect((await releases({ 'docs/API.md': 'And more' }, second('went well', 8))).playedIn).toBe('')
      expect((await releases({ 'docs/API.md': 'Still more' }, second('', 6))).playedIn).toBe('')
    },
    SLOW,
  )
})
