import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Copy } from '../../web/src/flows/say'
import { sentencesOf } from '../../web/src/flows/words'
import { wordsIn } from './words-in-pages'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const COPIES = import.meta.glob<Copy>('../../web*/src/copy/en.ts', { eager: true, import: 'en' })
/** What else people read that Anvaya says. */
const ELSEWHERE = [
  'teaser/index.html',
  'web-lamp/index.html',
  'api/src/core/helper/sentences.ts',
  'api/src/core/messages/index.ts',
  'api/src/reset-email.ts',
]

export interface Said {
  /** Its place in the words of a design, such as `children.add`, or else its file. */
  at: string
  en: string
}

const SAYS_SO = /child|parent|guardian|grown-up|nickname|kuttima|\bkids?\b|\bbab(?:y|ies)\b/iu
/** Everything there is about a child, whether it says so or not. */
const PLACES =
  /^(?:children|parents|places|whose|request|newHere|notYet|shelf|view|night|takenDown\.(?:take|mine|refused)|care\.withoutChildren)\.|^(?:takenDown\.refused|post\.nowForChild)$/u
/** But not that there is no connection, nor a bare button. */
const SAME_EVERYWHERE = /[tT]rouble\.(?:offline|signed_out|not_found|failed|too_many_tries)$/u
const SAYS_NOTHING = /^(?:Saved?\.?|One moment…|Not now|No limit|\d+ minutes)$/u

export const isAboutAChild = ({ at, en }: Said) =>
  SAYS_SO.test(en) || (PLACES.test(at) && !SAME_EVERYWHERE.test(at) && !SAYS_NOTHING.test(en))

/** Everything that Anvaya says to people, in English. */
export function allSaid(): Said[] {
  const inDesigns = Object.values(COPIES).flatMap((copy) =>
    sentencesOf(copy).flatMap(({ path, text }) =>
      (typeof text === 'string' ? [text] : Object.values(text)).map((en) => ({ at: path, en })),
    ),
  )
  const elsewhere = ELSEWHERE.flatMap((at) =>
    wordsIn(at, readFileSync(`${ROOT}${at}`, 'utf8')).map((en) => ({ at, en })),
  )
  return [...inDesigns, ...elsewhere]
}
