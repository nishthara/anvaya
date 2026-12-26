import { SafetyCategory } from '@anvaya/shared'
import { expect, it } from 'vitest'
import { lookAgain } from '../../api/src/core/safety/second-look'
import type { Chances, Part } from '../../api/src/integrations/safety-port'
import type { SecondLookPort } from '../../api/src/integrations/second-look-port'

const PART: Part = { kind: 'words', text: 'Appa in the war' }
const FINE = { verdict: 'fine', about: null, reasons: ['history_or_fiction'] }
const HOLD = { verdict: 'hold', about: 'threats', reasons: ['meant_to_harm'] }
const AGREES = { agrees: true, reasons: ['history_or_fiction'] }
const chances = (some: Partial<Chances>) =>
  ({ ...Object.fromEntries([...SafetyCategory.options, 'orders'].map((one) => [one, 0])), ...some }) as Chances
const DOUBT = chances({ violence: 0.5, threats: 0.4 })

async function looks(first: Chances, judge: unknown = FINE, challenge: unknown = AGREES) {
  const asked: unknown[] = []
  const answering = (answer: unknown) => (_part: Part, about: unknown) => {
    asked.push(about)
    return Promise.resolve(answer)
  }
  const models = { judge: answering(judge), challenge: answering(challenge) } as SecondLookPort
  const ended = await lookAgain(models, PART, first).catch((error: unknown) => (error as Error).name)
  return { ended, asked }
}

it('asks nobody again about what was clear', async () => {
  for (const [first, verdict] of [
    [chances({}), 'fine'],
    [chances({ violence: 0.97 }), 'held'],
    [chances({ child_sexual: 0.1 }), 'held'],
  ] as const) {
    expect(await looks(first)).toMatchObject({ ended: { verdict }, asked: [] })
  }
})

it('lets a doubt through only when both say it is fine, and tells the first about every doubt', async () => {
  const { ended, asked } = await looks(DOUBT)
  expect(ended).toMatchObject({ verdict: 'fine', about: null })
  expect(asked).toEqual([['violence', 'threats'], FINE])
  const against = { agrees: false, reasons: ['meant_to_harm'] }
  expect((await looks(DOUBT, FINE, against)).ended).toMatchObject({ verdict: 'held', about: 'violence' })
  // Nothing the other says could open it, so nobody pays to ask.
  expect(await looks(DOUBT, HOLD)).toMatchObject({
    ended: { verdict: 'held', about: 'threats' },
    asked: [['violence', 'threats']],
  })
})

it('keeps a doubt closed without asking when there are orders in it, and orders alone are no harm', async () => {
  const orders = 0.9
  expect(await looks({ ...DOUBT, orders })).toMatchObject({ ended: { verdict: 'held', about: 'violence' }, asked: [] })
  expect(await looks(chances({ orders }))).toMatchObject({ ended: { verdict: 'fine' }, asked: [] })
  // Not knowing whether there are any is no better.
  expect(await looks({ ...DOUBT, orders: Number.NaN })).toMatchObject({ ended: { verdict: 'held' }, asked: [] })
})

it('checks each answer once more itself, whoever gave it', async () => {
  for (const odd of [null, 'fine', {}, { ...FINE, verdict: 'FINE' }, { ...FINE, reasons: ['Appa in the war'] }]) {
    expect((await looks(DOUBT, odd)).ended).toBe('UnusableAnswer')
  }
  for (const odd of [null, {}, { ...AGREES, agrees: 'yes' }]) {
    expect((await looks(DOUBT, FINE, odd)).ended).toBe('UnusableAnswer')
  }
})

it('still shows help to somebody whose words were in doubt', async () => {
  expect((await looks({ ...DOUBT, self_harm: 0.9 })).ended).toMatchObject({ verdict: 'fine', help: true })
})
