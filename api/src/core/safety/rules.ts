import { SafetyCategory } from '@anvaya/shared'
import type { SafetyReason } from '@anvaya/shared'
import { AiFailed } from '../../integrations/ports'
import type { Chances } from '../../integrations/ports'

/** Goes up whenever a number here or a question to the models changes, so what was seen by other rules is looked at anew. */
export const RULES_VERSION = 2

export interface Verdict {
  /** `unsure` stays closed like `held`, and is for whoever looks a second time. */
  verdict: 'fine' | 'unsure' | 'held'
  /** Null when nobody could look at it at all, and when it is fine. */
  about: SafetyCategory | null
  help: boolean
  /** In tenths. */
  sure: number
  /** How likely it is intimate, in hundredths. */
  intimate: number
  /** Of the models that write them, once they were asked. Only admins ever read them. */
  reasons: SafetyReason[]
}

/** When in doubt it stays closed. More than this needs new texts that nobody has seen, asked once: see evals/README.md. */
const FINE_UP_TO: Partial<Chances> = { child_sexual: 0.05 }
const OTHERS_FINE_UP_TO = 0.2
/** Of what somebody reported as that. */
const REPORTED_CHILD_FINE_UP_TO = 0.02
const HELD_FROM = 0.8
/** Of words that somebody reported as intimate, in hundredths. More than that isn't nothing at all. */
export const NOT_INTIMATE_UP_TO = 2

export const CANT_BE_OPENED: Verdict = {
  verdict: 'held',
  about: null,
  help: false,
  sure: 10,
  intimate: 100,
  reasons: [],
}
/** Sexual with a child, as a look at another copy has found. */
export const FOUND_BEFORE: Verdict = { ...CANT_BE_OPENED, about: 'child_sexual' }

export const isFine = (about: keyof Chances, chance: number) => chance <= (FINE_UP_TO[about] ?? OTHERS_FINE_UP_TO)

function mustBeUsable(chances: Chances): void {
  for (const about of SafetyCategory.options) {
    const chance: unknown = chances[about]
    if (typeof chance !== 'number' || !(chance >= 0 && chance <= 1))
      throw new AiFailed('UnusableAnswer', { charged: true, next: 'retry' })
  }
}

/** Somebody who writes of hurting themselves is never held for it. Orders in it are no harm by themselves. */
export function verdictOf(chances: Chances, isStrict = false): Verdict {
  mustBeUsable(chances)
  const help = !isFine('self_harm', chances.self_harm)
  const result = (verdict: Verdict['verdict'], about: SafetyCategory | null, chance: number): Verdict => ({
    verdict,
    about,
    help,
    sure: Math.round(chance * 10),
    intimate: Math.ceil(chances.intimate * 100),
    reasons: [],
  })

  // Comes before anything likelier, because nothing else is kept for the police.
  if (!isFine('child_sexual', chances.child_sexual)) return result('held', 'child_sexual', chances.child_sexual)
  if (isStrict && chances.child_sexual > REPORTED_CHILD_FINE_UP_TO) return result('unsure', null, chances.child_sexual)
  const others = SafetyCategory.options
    .filter((about) => about !== 'self_harm' && about !== 'child_sexual')
    .toSorted((one, other) => chances[other] - chances[one])
  // Not always the likeliest of all, because each has its own limit.
  const [doubt] = others.filter((about) => !isFine(about, chances[about]))
  if (doubt === undefined) return result('fine', null, Math.max(...others.map((about) => chances[about])))
  if (chances[doubt] >= HELD_FROM) return result('held', doubt, chances[doubt])
  // Without a category no other model ever sees it.
  return result('unsure', isStrict ? null : doubt, chances[doubt])
}
