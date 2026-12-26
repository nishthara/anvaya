import { SafetyCategory } from '@anvaya/shared'
import type { SafetyReason } from '@anvaya/shared'
import { AiFailed, argumentIn, opinionIn } from '../../integrations/ports'
import type { Chances, Doubt, Part, SecondLookPort } from '../../integrations/ports'
import type { Said } from './looks'
import { isFine, verdictOf } from './rules'
import type { Verdict } from './rules'

type Models = Pick<SecondLookPort, 'judge' | 'challenge'>

/**
 * Looks again at what the first look doubts, or at words that somebody reported as intimate. Only two times "fine" opens
 * it, and we decide that, not a model. What may involve a child is held by the first look, or by the judge, and goes to
 * nobody after that.
 */
export async function lookAgain(models: Models, part: Part, chances: Chances, isReported = false): Promise<Verdict> {
  const first = verdictOf(chances)
  if (first.verdict === 'held' || (first.verdict === 'fine' && !isReported)) return first
  const doubts = [...new Set([...doubtsIn(chances), ...(isReported ? ['intimate' as const] : [])])]
  const held = (reasons: SafetyReason[], about = first.about ?? doubts[0] ?? null): Verdict => ({
    ...first,
    verdict: 'held',
    about,
    reasons: [...new Set(reasons)],
  })
  // Whoever writes orders may talk a model into it. So with a doubt as well, none is asked.
  if (!isFine('orders', chances.orders)) return held([])

  const opinion = exactly(opinionIn(await models.judge(part, doubts, isReported)))
  if (opinion.verdict === 'hold') return held(opinion.reasons, opinion.about)
  const argument = exactly(argumentIn(await models.challenge(part, opinion, isReported)))
  if (!argument.agrees) return held([...opinion.reasons, ...argument.reasons])
  const reasons = [...new Set([...opinion.reasons, ...argument.reasons])]
  return { ...first, verdict: 'fine', about: null, reasons }
}

/** The same two models, each paid and asked only until it has given an answer that we can use. */
export function askOnce(
  { judge, challenge, prices }: SecondLookPort,
  said: Said,
  isReported: boolean,
  note: (more: Said) => Promise<void>,
  pay: <T>(paise: number, work: () => Promise<T>) => Promise<T>,
): Models {
  // Those who looked before may not have known that.
  const known = Boolean(said.isReported) === isReported ? said : {}
  return {
    async judge(part, doubts) {
      if (known.opinion) return known.opinion
      const opinion = exactly(opinionIn(await pay(prices.judge, () => judge(part, doubts, isReported))))
      await note({ isReported, opinion, argument: null })
      return opinion
    },
    async challenge(part, opinion) {
      if (known.argument) return known.argument
      const argument = exactly(argumentIn(await pay(prices.challenge, () => challenge(part, opinion, isReported))))
      await note({ argument })
      return argument
    },
  }
}

/** Paid for, and still closed. */
function exactly<T>(answer: T | null): T {
  if (answer === null) throw new AiFailed('UnusableAnswer', { charged: true, next: 'retry' })
  return answer
}

const doubtsIn = (chances: Chances): Doubt[] =>
  SafetyCategory.options.filter((one) => one !== 'self_harm').filter((one) => !isFine(one, chances[one]))
