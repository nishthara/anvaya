import { execFileSync } from 'node:child_process'
import { cp, mkdir, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { temporaryFolders } from '../support/temporary'
import { inside, readWorkflow, runJob, stepsOf, words } from '../support/workflow'

const { PATH = '', HOME = '' } = process.env
const ours = fileURLToPath(new URL('../../', import.meta.url))
const newFolder = temporaryFolders()
const NAME = 'Would a page that is open now go on working?'
const NOBODY = ['-c', 'user.name=Nobody', '-c', 'user.email=nobody@example.com', '-c', 'commit.gpgsign=false']

const checks = async () => inside(inside((await readWorkflow('pull-request.yml')).jobs).checks)
/** One request, whose answer has this list of kinds. */
const contract = (kinds: string[]) => ({
  openapi: '3.1.0',
  paths: {
    '/v1/things': {
      get: {
        operationId: 'seeThing',
        responses: {
          200: {
            content: {
              'application/json': {
                schema: { type: 'object', properties: { of: { type: 'string', enum: kinds } }, required: ['of'] },
              },
            },
          },
        },
      },
    },
  },
})

interface Release {
  tag: string
  kinds: string[]
  sql?: string
}
/** Where the releases are, and a pull request's own copy of it, which has only its last commit, as on GitHub. */
async function pullRequest(releases: Release[], now: Omit<Release, 'tag'>) {
  const folder = await newFolder()
  const [origin, here] = [join(folder, 'origin'), join(folder, 'here')]
  const git = (...typed: string[]) => execFileSync('git', [...NOBODY, '-C', origin, ...typed])
  await mkdir(join(origin, 'docs'), { recursive: true })
  await mkdir(join(origin, 'db/migrations'), { recursive: true })
  git('init', '--quiet')
  const commits = async ({ kinds, sql = 'select 1;' }: Omit<Release, 'tag'>) => {
    await writeFile(join(origin, 'docs/openapi.json'), JSON.stringify(contract(kinds)))
    await writeFile(join(origin, 'db/migrations/0001_first.sql'), sql)
    git('add', '.')
    git('commit', '--quiet', '--allow-empty', '-m', 'A commit')
  }
  for (const { tag, ...one } of releases) {
    await commits(one)
    git('tag', tag)
  }
  await commits(now)
  execFileSync('git', ['clone', '--quiet', '--depth', '1', '--no-tags', `file://${origin}`, here])
  await cp(join(ours, 'scripts'), join(here, 'scripts'), { recursive: true })
  await cp(join(ours, 'package.json'), join(here, 'package.json'))
  await symlink(join(ours, 'node_modules'), join(here, 'node_modules'))
  const workflow = await readWorkflow('pull-request.yml')
  const steps = stepsOf(await checks()).filter(({ name }) => words(name) === NAME)
  expect(steps).toHaveLength(1)
  const asked = { event: 'push', secret: () => '' } as const
  return runJob(workflow, { ...(await checks()), steps }, asked, here, { PATH, HOME })
}

const BOTH = ['post', 'memory']

it('a pull request goes on when every page of the last release goes on working', async () => {
  const { code, summary } = await pullRequest([{ tag: 'v0.5.0', kinds: BOTH }], { kinds: BOTH })
  expect([code, summary]).toEqual([0, expect.stringContaining('Pages that are open go on working.')])
})

it('a new value in a fixed list stops it, and it says which', async () => {
  const { code, summary } = await pullRequest([{ tag: 'v0.5.0', kinds: BOTH }], { kinds: [...BOTH, 'letter'] })
  expect([code, summary]).toEqual([1, expect.stringContaining('seeThing: of can be letter')])
})

it('it is compared with the newest release by its number, and with nothing else that has a tag', async () => {
  const all = [...BOTH, 'letter']
  const releases = [
    { tag: 'v0.10.0', kinds: all },
    { tag: 'v0.9.0', kinds: BOTH },
    { tag: 'v0.11.0-try', kinds: BOTH },
    { tag: 'vacation', kinds: BOTH },
  ]
  expect((await pullRequest(releases, { kinds: all })).code).toBe(0)
})

it('a migration that a release has stays as it is', async () => {
  const { code, summary } = await pullRequest([{ tag: 'v0.5.0', kinds: BOTH }], { kinds: BOTH, sql: 'select 2;' })
  expect([code, summary]).toEqual([1, expect.stringContaining('0001_first.sql was changed')])
})

it('before the first release there is nothing to compare with', async () => {
  expect((await pullRequest([], { kinds: BOTH })).code).toBe(0)
})

it('it can turn a pull request red, and knows no key', async () => {
  const step = stepsOf(await checks()).find(({ name }) => words(name) === NAME)
  expect(step?.['continue-on-error']).toBeUndefined()
  expect(step?.if).toBeUndefined()
  expect(JSON.stringify(step)).not.toMatch(/secrets|token/i)
})
