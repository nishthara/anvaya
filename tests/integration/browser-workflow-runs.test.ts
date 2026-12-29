import { execFileSync } from 'node:child_process'
import { chmod, readFile, writeFile } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { expect, it } from 'vitest'
import { temporaryFolders } from '../support/temporary'
import { inside, readWorkflow, runJob, stepsOf, words } from '../support/workflow'
import type { Settings } from '../support/workflow'

const { PATH = '', HOME = '' } = process.env
const newFolder = temporaryFolders()
const secret = () => ''
const GETS = 'Get what films are made with'
const PLAYS = 'npm run test:browser'

const jobIn = async (file: string, name: string) => inside(inside((await readWorkflow(file)).jobs)[name])
const stepIn = (job: Settings, is: (step: Settings) => boolean): Settings => {
  const step = stepsOf(job).find(is)
  if (!step) throw new Error('There is no such step')
  return step
}
const gets = ({ name }: Settings) => name === GETS
const plays = ({ run }: Settings) => words(run).includes(PLAYS)

/** Runs these steps with an npm and a sudo that only write down what they were asked. `sudo` gives these codes, one by one. */
async function runs(steps: Settings[], { inputs = {}, npm = 0, sudo = [] as number[] } = {}) {
  const folder = await newFolder()
  const write = async (name: string, text: string) => {
    await writeFile(join(folder, name), `#!/bin/bash\n${text}\n`)
    await chmod(join(folder, name), 0o755)
  }
  await write(
    'npm',
    `printf '%s\\n' "$@" >> npm.txt\necho "$DESIGN" > design.txt\necho "This is wrong" >&2\nexit ${String(npm)}`,
  )
  await write(
    'sudo',
    `echo "$@" | tr '\\n' ' ' >> sudo.txt\necho >> sudo.txt\ncodes=(${sudo.join(' ')})\nexit "\${codes[$(wc -l < sudo.txt) - 1]:-0}"`,
  )
  const asked = { event: 'push' as const, secret, inputs, matrix: { part: '2' }, temp: folder }
  const env = { PATH: folder + delimiter + PATH, HOME, RUNNER_TEMP: folder }
  const ran = runJob({}, { steps }, asked, folder, env)
  const read = (name: string) => readFile(join(folder, name), 'utf8').catch(() => '')
  return {
    ...ran,
    npm: (await read('npm.txt')).split('\n').slice(0, -1),
    design: (await read('design.txt')).trim(),
    sudo: (await read('sudo.txt')).split('\n').slice(0, -1),
    log: await read('left/log.txt'),
  }
}

it('a pull request plays grey, and the full regression every file, once in grey and once in the lamp', async () => {
  const play = stepIn(await jobIn('browser.yml', 'parts'), plays)
  const all = ['run', 'test:browser', '--', '--shard=2/4']
  const grey = await runs([play])
  expect(grey.npm).toEqual([...all, '--exclude', 'tests/browser/{lamp-*,goes-online}.test.ts'])
  const every = await runs([play], { inputs: { every: 'true' } })
  expect(every.npm).toEqual([...all, '--exclude', 'tests/browser/lamp-*.test.ts'])
  const lamp = await runs([play], { inputs: { every: 'true', design: 'web-lamp' } })
  expect(lamp.npm.slice(0, 5)).toEqual([...all, '--exclude'])
  expect([grey.design, every.design, lamp.design]).toEqual(['web-grey', 'web-grey', 'web-lamp'])
})

it('beside it a pull request plays the lamp’s own pages, in the lamp', async () => {
  const play = stepIn(await jobIn('browser.yml', 'lamp'), plays)
  const { npm, design } = await runs([play])
  expect([design, npm.slice(0, 3)]).toEqual(['web-lamp', ['run', 'test:browser', '--']])
  expect(npm.slice(3)).toEqual(expect.arrayContaining(['tests/browser/lamp-', 'tests/browser/home-']))
})

it.each(['parts', 'lamp'])('a red part is red, and its log says why: %s', async (name) => {
  const play = stepIn(await jobIn('browser.yml', name), plays)
  const { code, log } = await runs([play], { npm: 1 })
  expect([code === 0, log]).toEqual([false, 'This is wrong\n'])
})

const GETTING: [string, string][] = [
  ['browser.yml', 'parts'],
  ['play.yml', 'play'],
]

it.each(GETTING)('%s tries three times to get what films are made with, never for long', async (file, name) => {
  const job = await jobIn(file, name)
  const step = stepIn(job, gets)
  expect((await runs([step])).sudo).toHaveLength(1)
  const again = await runs([step], { sudo: [124, 0] })
  expect([again.code, again.sudo.length]).toEqual([0, 2])
  const never = await runs([step], { sudo: [124, 100, 124, 0] })
  expect([never.code === 0, never.sudo.length]).toEqual([false, 3])
  for (const asked of never.sudo) expect(asked).toContain('ffmpeg fonts-inter fonts-noto-core')
  // All of them together are over before the step is stopped.
  const most = never.sudo.map((asked) => Number(/\btimeout --kill-after=5 (\d+) /.exec(asked)?.[1]) + 5)
  expect(most.reduce((a, b) => a + b)).toBeLessThanOrEqual(260)
  expect(Number(step['timeout-minutes'])).toBe(5)
  expect(Number(job['timeout-minutes'])).toBeGreaterThanOrEqual(
    stepsOf(job).reduce((sum, one) => sum + Number(one['timeout-minutes'] ?? 0), 2),
  )
  // Once it hung, and nobody could see where.
  expect(words(step.run)).not.toContain('/dev/null')
  // The same everywhere.
  expect(step.run).toBe(stepIn(await jobIn('play.yml', 'play'), gets).run)
})

it('from the second time on it asks another of the servers that the machine knows, and the slow one last', async () => {
  const step = stepIn(await jobIn('browser.yml', 'parts'), gets)
  const { sudo } = await runs([step], { sudo: [124, 124, 124] })
  const folder = await newFolder()
  const list = join(folder, 'apt-mirrors.txt')
  const [slow, second, third] = [
    'http://azure.archive.example/ubuntu/',
    'https://archive.example/ubuntu/',
    'https://security.example/ubuntu/',
  ]
  const orders: string[] = []
  await writeFile(list, `${slow}\tpriority:1\n${second}\tpriority:2\n${third}\tpriority:3\n`)
  for (const asked of sudo) {
    // What it does to the list, without the rest.
    const [, change = 'false', which = ''] = /bash -c (.*? fi) .* try (\d)/.exec(asked) ?? []
    execFileSync('bash', ['-c', change.replace('/etc/apt/apt-mirrors.txt', list), 'try', which])
    const lines = (await readFile(list, 'utf8')).trim().split('\n')
    const priority = (line: string) => Number(line.split('priority:')[1])
    orders.push(
      lines
        .toSorted((a, b) => priority(a) - priority(b))
        .map((line) => line.split('\t')[0])
        .join(' '),
    )
  }
  expect(orders).toEqual(
    [
      [slow, second, third],
      [second, third, slow],
      [second, third, slow],
    ].map((all) => all.join(' ')),
  )
})

it.each(GETTING)('%s stops without them, and says that it isn’t the app', async (file, name) => {
  const job = await jobIn(file, name)
  const step = stepIn(job, gets)
  expect(step['continue-on-error']).toBeUndefined()
  const { code, output } = await runs([step], { sudo: [124, 124, 124] })
  expect(code).not.toBe(0)
  expect(output).toMatch(/^::error::.*Nothing is wrong with the app/m)
  // What plays comes after it, and doesn't ask to be run whatever happened.
  const later = stepsOf(job).slice(stepsOf(job).indexOf(step) + 1)
  expect(later.find((one) => /test:browser|film\.js/.test(words(one.run)))).toMatchObject({
    run: expect.any(String) as string,
  })
  for (const { if: when, uses } of later) if (when !== undefined) expect(words(uses)).toContain('upload-artifact')
})
