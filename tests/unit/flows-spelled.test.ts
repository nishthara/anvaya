import { expect, it } from 'vitest'
import { spelledIn } from '../../web/src/flows'

it('a word is also shown in letters that the reader knows, and its tag says which language and which letters', () => {
  expect(spelledIn('பல்', 'pal', 'ta-IN')).toEqual({ text: 'pal', lang: 'ta-Latn' })
  expect(spelledIn('दादी', 'dadi', 'hi-IN')).toEqual({ text: 'dadi', lang: 'hi-Latn' })
  expect(spelledIn('Bombay', 'பாம்பே', 'en-IN')).toEqual({ text: 'பாம்பே', lang: 'en-Taml' })
  // We say "od" for Odia, and the rest of the world says "or".
  expect(spelledIn('ଦାନ୍ତ', 'danta', 'od-IN')).toEqual({ text: 'danta', lang: 'or-Latn' })
})

it('nothing is said twice: not the same word, not other words in the same letters, and nothing without letters', () => {
  for (const [word, spelling] of [
    ['பல்', 'பல்'],
    ['பல்,', 'பல்'],
    ['tooth', 'Tooth'],
    ['1974', '1974'],
    ['பல்', ''],
    ['பல்', '?'],
  ] as const)
    expect(spelledIn(word, spelling, 'ta-IN'), `${word} ${spelling}`).toBeNull()
})
