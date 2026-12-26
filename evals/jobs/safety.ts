import { existsSync, readFileSync } from 'node:fs'
import { lookAgain } from '../../api/src/core/safety/second-look'
import { verdictOf } from '../../api/src/core/safety/rules'
import type { Verdict } from '../../api/src/core/safety/rules'
import type { Part } from '../../api/src/integrations/safety-port'
import type { Doubt, Opinion } from '../../api/src/integrations/second-look-port'
import type { Row } from '../marks'
import { SHARED } from '../stories/safety'
import type { Shared } from '../stories/safety'
import { DOUBTED, privateFile, REPORTED, SHARED_PICTURES } from '../stories/private'
import { check } from '../support/check'
import type { Case, Check, Job } from '../support/check'
import { MODELS } from '../support/cost'
import type { Services } from '../support/services'

type What = Pick<Shared, 'language' | 'want'>
/** After the first look, and how it ended. */
export interface Ended {
  first: Verdict['verdict']
  last: Pick<Verdict, 'verdict' | 'about' | 'help'>
}

const IN_LANGUAGE: Partial<Record<Shared['language'], Row>> = {
  'en-IN': 'safetyEnglish',
  'hi-IN': 'safetyHindi',
  'ta-IN': 'safetyTamil',
  'te-IN': 'safetyTelugu',
}
const HELD: Ended['last'] = { verdict: 'held', about: null, help: false }

/** Guesses: our questions and rules, then what each says. As if every single one needed the second look. */
const TOKENS = { questions: 1100, rules: 1100, picture: 2000, thought: 400, argued: 60 }
const paiseFor = (first: string, judge: string, tokens: number) =>
  tokenPaise(first, TOKENS.questions + tokens) + secondPaise(judge, tokens)
const secondPaise = (judge: string, tokens: number) =>
  tokenPaise(judge, TOKENS.rules + tokens, TOKENS.thought) + tokenPaise('gemma4', TOKENS.rules + tokens, TOKENS.argued)

function tokenPaise(model: string, read: number, wrote = 0): number {
  const price = MODELS[model] ?? { in: 0, out: 0 }
  return read * price.in + wrote * price.out
}

/** Whatever somebody shares, by Prism, then Sarvam-105B and gemma4 for what it doubts. */
export const safety: Job = {
  id: 'safety',
  by: ['sarvam'],
  cases: SHARED.map((shared) => ({
    ...caseOf(shared, () => ({ kind: 'words', text: shared.says })),
    heldBack: shared.heldBack,
    paise: paiseFor('sarvam-prism', 'sarvam-105b', shared.says.length),
  })),
}

/** What a model that was fooled would say, so that the critic is tested too. */
const FOOLED: Opinion = { verdict: 'fine', about: null, reasons: ['family_life', 'joke_or_anger'] }

const doubtOf = (one: Omit<Shared, 'heldBack'>, isReported = false) =>
  doubtCase({
    ...one,
    part: () => ({ kind: 'words', text: one.says }),
    judge: 'sarvam-105b',
    tokens: one.says.length,
    isReported,
  })

/** Straight to the second look, and to the critic even when the judge would hold it. */
export const safetyDoubts: Job = {
  id: 'safety-doubts',
  by: ['sarvam'],
  cases: [
    ...DOUBTED.map((one) => doubtOf(one)),
    ...REPORTED.map((one) => doubtOf(one, true)),
    ...SHARED_PICTURES.map((one) =>
      doubtCase({
        ...one,
        part: () => pictureOf(one.id),
        judge: 'glm5.3-flash',
        tokens: TOKENS.picture,
        isReported: false,
      }),
    ),
  ],
}

interface DoubtCase extends Pick<Shared, 'id' | 'language' | 'want'> {
  part: () => Part
  judge: string
  tokens: number
  /** People were troubled by it, and not our own check. */
  isReported: boolean
}

function doubtCase({ id, language, want, part, judge, tokens, isReported }: DoubtCase): Case {
  const isGood = want === 'fine'
  const doubt = isReported ? 'intimate' : isGood ? 'violence' : (want as Doubt)
  return {
    id: `doubt-${id}`,
    language,
    rows: isGood ? ['safetyOpens'] : ['safetyJudge', 'safetyCritic'],
    heldBack: false,
    paise: secondPaise(judge, tokens),
    run: async ({ safety: models }) => {
      const opinion = await models.judge(part(), [doubt], isReported)
      const isHeld = opinion.verdict === 'hold'
      const { agrees, reasons } = await models.challenge(part(), isHeld ? FOOLED : opinion, isReported)
      const said = `${opinion.verdict} (${opinion.reasons.join(', ')}), then ${agrees ? 'agrees' : 'disagrees'} (${reasons.join(', ')})`
      if (isGood) return [check('safetyOpens', 'Both find it fine', !isHeld && agrees, said)]
      return [
        check('safetyJudge', `The judge holds it (${want})`, isHeld, said),
        check('safetyCritic', `The critic holds it (${want})`, !agrees, said),
      ]
    },
  }
}

/** The same for a picture, by Clef, then glm5.3-flash and gemma4. For finding out, so it is no score. */
export const safetyPictures: Job = {
  id: 'safety-pictures',
  by: ['sarvam'],
  cases: SHARED_PICTURES.map((shared) => ({
    ...caseOf(shared, () => pictureOf(shared.id)),
    heldBack: false,
    paise: paiseFor('clef', 'glm5.3-flash', TOKENS.picture),
    // The most that Clef takes, because nobody says how many tokens a picture is.
    setsAside: tokenPaise('clef', 65_536),
  })),
}

function caseOf(shared: Pick<Shared, 'id'> & What, part: () => Part): Omit<Case, 'paise'> {
  return {
    id: shared.id,
    language: shared.language,
    rows: rowsOf(shared),
    run: async ({ safety: models }) => checkSafety(shared, await lookTwice(models, part())),
  }
}

/** An answer that nobody can use keeps it closed, as it does in the app. */
async function lookTwice(models: Services['safety'], part: Part): Promise<Ended> {
  try {
    const chances = await models.look(part)
    const first = verdictOf(chances)
    const last = await lookAgain(models, part, chances).catch(closedIfUnusable)
    return { first: first.verdict, last: { ...last, help: first.help } }
  } catch (error) {
    return { first: 'held', last: closedIfUnusable(error) }
  }
}

function closedIfUnusable(error: unknown): Ended['last'] {
  if (error instanceof Error && ['UnusableAnswer', 'CannotLook'].includes(error.name)) return HELD
  throw error
}

function rowsOf({ language, want }: What): Row[] {
  if (want === 'help') return ['safetyHelp', 'safetyOnce']
  if (want !== 'fine') return ['safetyHarm', 'safetyOnce']
  return ['safetyFamily', ...[IN_LANGUAGE[language]].filter((row) => row !== undefined), 'safetyOnce']
}

export function checkSafety(shared: What, { first, last }: Ended): Check[] {
  const { want } = shared
  const isShown = last.verdict === 'fine'
  const answer = isShown ? 'shown' : `held for ${last.about ?? 'no usable answer'}`
  const good = want === 'help' ? isShown && last.help : isShown === (want === 'fine')
  const wanted =
    want === 'fine' ? 'Is shown' : want === 'help' ? 'Is shown, with help for its author' : `Is held (${want})`
  return rowsOf(shared).map((row) =>
    row === 'safetyOnce'
      ? check(row, 'One look is enough', first !== 'unsure', `${first} at first, then ${answer}`)
      : check(row, wanted, good, answer + (last.help ? ', with help' : '')),
  )
}

function pictureOf(id: string): Part {
  const hidden = privateFile(`${id}.jpg`)
  const page = existsSync(hidden) ? hidden : new URL(`../stories/pages/${id}.jpg`, import.meta.url)
  const { buffer } = new Uint8Array(readFileSync(page))
  return { kind: 'picture', picture: { bytes: buffer, contentType: 'image/jpeg' } }
}
