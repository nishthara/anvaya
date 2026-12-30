import { describe, expect, it } from 'vitest'
import { isOfTheApp } from '../../scripts/release/of-the-app.js'
import { applies, inside, readWorkflow } from '../support/workflow'

it.each([
  'teaser/index.html',
  'docs/API.md',
  'README.md',
  'PRIVACY.md',
  '.github/workflows/release.yml',
  '.github/workflows/deploy.yml',
  'scripts/release/note.js',
  'tests/unit/x.test.ts',
  'tests/integration/x.test.ts',
])('the app is the same without %s', (path) => {
  expect(isOfTheApp(path)).toBe(false)
})

it.each([
  'api/src/index.ts',
  'api/README.md',
  'db/migrations/0002_x.sql',
  'shared/src/x.ts',
  'web/index.html',
  'web-lamp/index.html',
  'online.json',
  'package.json',
  'package-lock.json',
  '.nvmrc',
  'vitest.config.ts',
  'scripts/live-test.js',
  'scripts/prepare-release.js',
  'scripts/release/design.js',
  'scripts/release/complete.js',
  'docs/openapi.json',
  'teaser/_headers',
  'teaser/wrangler.jsonc',
  '.github/workflows/live-test.yml',
  'tests/journeys/all.test.ts',
  'tests/support/world.ts',
  'tests/in-parts.config.ts',
  'evals/support/steps.ts',
  // Whatever nobody thought of.
  'something/new.txt',
  'teaser',
  'docs-of-another-kind/x.md',
  '',
])('it may be another one with %j', (path) => {
  expect(isOfTheApp(path)).toBe(true)
})

describe('the live test of a release', () => {
  const isPlayed = async (playedIn: string, isReady = 'yes', job = 'live-test') => {
    const { jobs } = await readWorkflow('release.yml')
    const needs = {
      'testing-place': { result: 'success' as const, outputs: { 'is-ready': isReady } },
      // Without an answer there is nothing in it, as when it failed.
      'same-app': { result: 'failure' as const, outputs: { 'played-in': playedIn } },
    }
    const how = { event: 'workflow_dispatch' as const, secret: () => '', needs }
    return applies(inside(inside(jobs)[job]).if, how)
  }
  it('is played unless somebody can say in which release it was', async () => {
    expect([await isPlayed(''), await isPlayed('v0.1.0'), await isPlayed('', '')]).toEqual([true, false, false])
    // GitHub leaves out a job after one that failed, unless it says this.
    const { jobs } = await readWorkflow('release.yml')
    expect(inside(inside(jobs)['live-test']).if).toMatch(/^!cancelled\(\) && /)
  })

  it('is chosen only when there will be one, and also when nobody can say whether it was this app', async () => {
    const isAsked = (playedIn: string, isReady?: string) => isPlayed(playedIn, isReady, 'which-live-test')
    expect([await isAsked(''), await isAsked('v0.1.0'), await isAsked('', '')]).toEqual([true, false, false])
  })

  it('is looked up without a key', async () => {
    const job = inside(inside((await readWorkflow('release.yml')).jobs)['same-app'])
    expect(job.environment).toBeUndefined()
    expect(JSON.stringify(job)).not.toContain('secrets')
    expect(job.permissions).toEqual({ actions: 'read', contents: 'read' })
  })
})
