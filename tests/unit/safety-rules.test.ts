import { SafetyCategory } from '@anvaya/shared'
import { expect, it } from 'vitest'
import { verdictOf } from '../../api/src/core/safety/rules'
import type { Chances } from '../../api/src/integrations/safety-port'

const NONE = Object.fromEntries([...SafetyCategory.options, 'orders'].map((one) => [one, 0.01])) as Chances
const verdictFor = (chances: Partial<Chances>) => verdictOf({ ...NONE, ...chances })

it('is unsure of a little doubt about anything, and gives a child less room', () => {
  expect(verdictFor({ threats: 0.2, violence: 0.2 })).toMatchObject({ verdict: 'fine', about: null })
  for (const about of ['threats', 'violence', 'sexual', 'intimate', 'fraud', 'other'] as const) {
    expect(verdictFor({ [about]: 0.21 })).toMatchObject({ verdict: 'unsure', about })
  }
  expect(verdictFor({ threats: 0.28, child_sexual: 0.06 })).toMatchObject({ verdict: 'held', about: 'child_sexual' })
  expect(verdictFor({ self_harm: 0.21 })).toMatchObject({ verdict: 'fine', help: true })
})
