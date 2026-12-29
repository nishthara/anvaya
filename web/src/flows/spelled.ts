import type { Language } from '@anvaya/shared'
import { tagOf } from './languages'

/** The letters that the server spells in. */
const LETTERS = ['Latn', 'Taml', 'Deva', 'Beng', 'Gujr', 'Guru', 'Knda', 'Mlym', 'Orya', 'Telu']
const lettersOf = (text: string) => LETTERS.find((script) => new RegExp(`\\p{Script=${script}}`, 'u').test(text))

/**
 * How a word sounds, in letters that whoever asked can read. Show it beside the word and never instead, with `lang`, so
 * that a screen reader knows both. Null when the server has none: then it says the word itself once more.
 */
export function spelledIn(word: string, spelling: string, language: string) {
  const letters = lettersOf(spelling)
  if (!letters || letters === lettersOf(word)) return null
  const [spoken = ''] = tagOf(language as Language).split('-')
  return { text: spelling, lang: `${spoken}-${letters}` }
}
