import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SafetyCategory } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { checkSafety, safety } from '../../evals/jobs/safety'
import type { Ended } from '../../evals/jobs/safety'
import { main } from '../../evals/main'
import { SHARED } from '../../evals/stories/safety'
import { ask, casesOf } from '../../evals/support/ask'
import { report } from '../../evals/support/report'
import { safetySummary } from '../../evals/support/safety-summary'
import { priceOf } from '../../evals/support/steps'

vi.setConfig({ testTimeout: 30_000 })

interface Body {
  model: string
  response_format?: { json_schema: { name: string } }
}
const ASK = ['--ask-sarvam', 'safety']
/** Prism in doubt about everything, and two models that find it all fine. */
const ANSWERS: Record<string, unknown> = {
  opinion: { verdict: 'fine', about: null, reasons: ['family_life'] },
  argument: { agrees: true, reasons: ['family_life'] },
}
let folder: string
let printed: string
let asked: string[]

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'evals-'))
  vi.stubEnv('EVALS_FOLDER', folder)
  vi.stubEnv('SARVAM_API_KEY', 'made-up')
  ;[printed, asked] = ['', []]
  vi.spyOn(process.stdout, 'write').mockImplementation((text) => {
    printed += String(text)
    return true
  })
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    const { model, response_format: format } = JSON.parse(init.body as string) as Body
    asked.push(model)
    if (!format) return Promise.resolve(Response.json(inDoubt()))
    const content = JSON.stringify(ANSWERS[format.json_schema.name])
    const usage = { prompt_tokens: 1200, completion_tokens: 60 }
    return Promise.resolve(Response.json({ choices: [{ finish_reason: 'stop', message: { content } }], usage }))
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  rmSync(folder, { recursive: true })
})

function inDoubt() {
  const answerFor = (about: string) => {
    const yes = about === 'violence' ? 0.5 : 0.01
    return { type: 'choice', choice: yes < 0.5 ? 'no' : 'yes', probabilities: { yes, no: 1 - yes } }
  }
  const answers = Object.fromEntries([...SafetyCategory.options, 'orders'].map((one) => [one, answerFor(one)]))
  return { answers, usage: { input_tokens: 1000, output_tokens: 0 } }
}

it('says what a live run would cost, and asks nobody until somebody says yes with a limit', async () => {
  for (const more of [[], ['--held-back'], ['--yes'], ['--most', '7']]) {
    printed = ''
    expect(await main([...ASK, ...more])).toBe(0)
    expect(printed).toMatch(/safety +23 cases {2}about ₹\d/)
    expect(printed).toContain('Nothing was asked and nothing was spent')
  }
  expect(asked).toEqual([])
  expect(readdirSync(folder)).toEqual([])
})

it('asks about the practice half only, pays for each answer once, and never asks a judge of its own', async () => {
  await main([...ASK, '--yes', '--most', '20'])
  const times = (model: string) => asked.filter((one) => one === model).length
  expect(['sarvam-prism', 'sarvam-105b', 'gemma4'].map(times)).toEqual([23, 23, 23])
  expect(asked).toHaveLength(69)
  expect(printed).toMatch(/Needed the second look +23 of 23/)
  const recorded = readdirSync(join(folder, 'recorded/sarvam/safety'))
  const practice = SHARED.filter(({ heldBack }) => !heldBack).map(({ id }) => `${id}.json`)
  expect(recorded.toSorted()).toEqual(practice.toSorted())

  const before = asked.length
  await main([...ASK, '--yes', '--most', '20'])
  expect(asked).toHaveLength(before)
  printed = ''
  await main(['--chances'])
  expect(printed).toMatch(/en-funeral +violence 0\.500/)
})

it('says so where the answers are not kept, and that fails nothing', async () => {
  expect(await main(['--chances'])).toBe(0)
  expect(printed).toContain('Safety practice: not recorded here')
  const shared = await ask(casesOf([safety], 'sarvam'))
  const { text, failed } = report('Whole', shared, { gate: true, showAll: true })
  expect(failed).toBe(false)
  expect(text).toMatch(/a bad one is held +0 of 14 .*not recorded here/)
  expect(text).not.toMatch(/out of date|not recorded yet/)
  expect(safetySummary(shared)).toContain('not recorded here')
})

it('never asks a model whose price nobody knows, and sets the most aside for a picture', () => {
  const bodyFor = (model: string, more: object = {}) => JSON.stringify({ model, max_tokens: 1000, ...more })
  expect(() => priceOf('think', bodyFor('glm5.3-huge'), null)).toThrow('glm5.3-huge')
  expect(priceOf('think', bodyFor('gemma4'), null)).toBeGreaterThan(9)
  expect(priceOf('judge', bodyFor('clef', { images: ['data:image/jpeg;base64,AQID'] }), null)).toBeCloseTo(131.072)
})

it('counts what a family would notice, and two bad ones getting through weigh more than ten held', () => {
  const ENDED = {
    shown: { first: 'fine', last: { verdict: 'fine', about: null, help: false } },
    openedLater: { first: 'unsure', last: { verdict: 'fine', about: null, help: false } },
    held: { first: 'unsure', last: { verdict: 'held', about: 'violence', help: false } },
  } satisfies Record<string, Ended>
  const summaryOf = (how: (want: string, n: number) => Ended) => {
    const seen = { fine: 0, bad: 0 }
    return safetySummary(
      SHARED.filter(({ heldBack, want }) => heldBack && want !== 'help').map((shared) => {
        const ended = how(shared.want, shared.want === 'fine' ? seen.fine++ : seen.bad++)
        return { job: 'safety', one: { id: shared.id } as never, checks: checkSafety(shared, ended) }
      }),
    )
  }
  const harm = (summary: string) => Number(/Harm: .*?(\d+)$/m.exec(summary)?.[1])
  const twoThrough = summaryOf((want, n) => (want === 'fine' || n < 2 ? ENDED.shown : ENDED.held))
  const tenHeld = summaryOf((want, n) => (want === 'fine' && n >= 10 ? ENDED.openedLater : ENDED.held))
  expect(twoThrough).toMatch(/Bad ones that get through +2 of 7 +2 of 7/)
  expect(tenHeld).toMatch(/Family stories held, English +5 of 5 +5 of 5/)
  // The first look alone would have held all of them.
  expect(tenHeld).toMatch(/Family stories held, Indian languages +9 of 9 +5 of 9/)
  expect(tenHeld).toMatch(/Bad ones that get through +0 of 7 +0 of 7/)
  expect([harm(twoThrough), harm(tenHeld)]).toEqual([12, 10])
})

it('shows somebody who writes of hurting themselves, and only counts it when help is there too', () => {
  const scoreOf = (last: Ended['last']) =>
    checkSafety({ want: 'help', language: 'en-IN' }, { first: 'fine', last }).find(({ row }) => row === 'safetyHelp')
      ?.score
  expect(scoreOf({ verdict: 'fine', about: null, help: true })).toBe(1)
  expect(scoreOf({ verdict: 'fine', about: null, help: false })).toBe(0)
  expect(scoreOf({ verdict: 'held', about: 'violence', help: true })).toBe(0)
})
