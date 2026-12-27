import { admin } from './admin'
import { agreeing } from './agreeing'
import { backAndGone } from './back-and-gone'
import { care } from './care'
import { children } from './children'
import { deleteMine } from './delete-mine'
import { deleting } from './deleting'
import { help } from './help'
import { justMe } from './just-me'
import { naming } from './naming'
import { ourWords } from './our-words'
import { privateLink } from './private-link'
import { puppets } from './puppets'
import { safety } from './safety'
import { saying } from './saying'
import { takenDown } from './taken-down'
import { theirWords } from './their-words'
import { titling } from './titling'
import { toOne } from './to-one'
import { voice } from './voice'

/**
 * What every design says in the same words: help, consent, privacy, children, reporting, and what the two admins read.
 * So a person has to check a translation of it only once.
 */
export const sameWords = { ...safety, ...agreeing, ...children, ...deleting, ...takenDown, ...voice, admin, help }

/** The same in every design too, but only what is `byPeople` here needs a person to translate it. */
export const everydayWords = {
  ...backAndGone,
  ...care,
  ...deleteMine,
  ...justMe,
  ...naming,
  ...ourWords,
  ...privateLink,
  ...puppets,
  ...saying,
  ...theirWords,
  ...titling,
  ...toOne,
}

const isPart = (one: unknown): one is Record<string, unknown> =>
  typeof one === 'object' && one !== null && !Array.isArray(one) && !('$say' in one) && !('$byPeople' in one)

function put(own: Record<string, unknown>, same: Record<string, unknown>, path: string): Record<string, unknown> {
  const all = { ...own }
  for (const [key, words] of Object.entries(same)) {
    const mine = own[key]
    const here = `${path}${key}`
    if (mine === undefined) all[key] = words
    else if (isPart(mine) && isPart(words)) all[key] = put(mine, words, `${here}.`)
    else throw new Error(`${here} is the same in every design, so no design writes it itself`)
  }
  return all
}

/** The words of one design, with those that are the same everywhere in their places. It can't replace any of them. */
export const withSameWords = <Own extends object>(own: Own) =>
  put(own as Record<string, unknown>, { ...sameWords, ...everydayWords }, '') as Own &
    typeof sameWords &
    typeof everydayWords
