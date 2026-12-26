import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { SafetyCategory } from '@anvaya/shared'
import ts from 'typescript'
import { expect, it, vi } from 'vitest'
import { secondLookChoice } from '../../api/src/choices'
import { arjunStartsACircle, must } from '../support/people'
import { report, safeFamily } from '../support/safety'
import { createPost, writes } from '../support/timelines'
import { deploysWorkers } from '../support/worker'

vi.setConfig({ testTimeout: 30_000 })
const deploy = deploysWorkers()

const SETTING = 'SAFETY_SECOND_LOOK'
const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const read = (file: string) => readFileSync(ROOT + file, 'utf8')
/** What a release gives to the live app. Nothing else can be a setting there: see `scripts/prepare-release.js`. */
const { vars, secrets } = ts.parseConfigFileTextToJson('wrangler.jsonc', read('api/wrangler.jsonc')).config as {
  vars: Record<string, string>
  secrets: { required: string[] }
}

it('nobody takes a second look anywhere, because no place that we have names the setting', () => {
  expect(secondLookChoice({})).toBe('off')
  expect(secondLookChoice(vars)).toBe('off')
  expect(secrets.required).not.toContain(SETTING)
  // On the machine of whoever builds.
  expect(read('api/.dev.vars.example').split('\n')).toContain(`${SETTING}=off`)
  // For testing, for releases and for everything else that GitHub runs or that is begun by hand.
  const files = execFileSync('git', ['ls-files', '.github', 'scripts', 'api/*.js', 'package.json'], {
    cwd: ROOT,
    encoding: 'utf8',
  }).split('\n')
  expect(files.length).toBeGreaterThan(20)
  expect(files.filter((file) => file !== '' && read(file).includes(SETTING))).toEqual([])
})

const chance = (yes: number) => ({ type: 'choice', choice: 'no', probabilities: { yes, no: 1 - yes } })
const inDoubt = () => {
  const all = [...SafetyCategory.options, 'orders'] as const
  return Response.json({ answers: Object.fromEntries(all.map((one) => [one, chance(one === 'violence' ? 0.5 : 0)])) })
}
/** Something that the first look isn't sure of, in the app as it is deployed. Gives back which models were asked. */
async function sharesADoubt(settings: Record<string, string>) {
  const live = await deploy(settings)
  live.sarvam.answers.set('judge', inDoubt)
  const { arjun, circle } = await arjunStartsACircle(live)
  const { id } = must(await createPost(arjun, { text: 'Appa in the war', circleIds: [circle.id] }))
  await live.settle()
  await live.pooler.db.exec(`update safety_check set next_try_at = now() where next_try_at < 'infinity'`)
  await live.tick()
  const [check] = (
    await live.pooler.db.query<{ status: string }>('select status from safety_check where post_id = $1', [id])
  ).rows
  const models = live.sarvam.sent.map(({ body }) => (body as { model?: string } | null)?.model)
  return { status: check?.status, models: new Set(models.filter((model) => model !== undefined)) }
}

it('the live app asks only the first look about a doubt, and keeps it closed', async () => {
  const { status, models } = await sharesADoubt(
    Object.fromEntries(Object.entries(vars).filter(([name]) => name.startsWith('SAFETY'))),
  )
  expect(status).toBe('unsure')
  expect([...models]).toEqual(['sarvam-prism'])
})

it('and this would show it, if anybody ever did', async () => {
  const { models } = await sharesADoubt({ [SETTING]: 'sarvam' })
  expect([...models]).toContain('sarvam-105b')
})

it('nor does a report begin one', async () => {
  const { world, arjun, meera, circle } = await safeFamily()
  const id = await writes(arjun.call, 'Appa in the river', [circle])
  await world.settle()
  must(await report(meera.call, { kind: 'post', id }, 'intimate'))
  await world.settle()
  await world.db.query(`update safety_check set next_try_at = now() where next_try_at < 'infinity'`)
  await world.tick()
  await world.tick()
  expect(new Set(world.safety.asked.map(({ pass }) => pass))).toEqual(new Set(['look']))
})
