import { expect, it } from 'vitest'
import { NewsItem } from '../../shared/src'
import { wordsFrom } from '../../web/src/flows/words'
import { en } from '../../web-grey/src/copy/en'
import { newLine } from '../../web-grey/src/whats-new'

const { words } = wordsFrom(en, null)
const ID = '7a0c1c6e-6d0f-4a5e-9f0b-2f6d5f1a3c01'
const item = (more: object) =>
  NewsItem.parse({
    ...{ kind: 'story', circleId: ID, circleName: 'Raman family', threadId: ID, turnId: ID },
    ...{ from: { personId: ID, name: 'Kuttima' }, arrivedAt: '2026-12-29T10:00:00.000Z', ...more },
  })
const opens = (more: object, isFirst = false) => {
  const said = item(more)
  return newLine(
    { is: 'said', key: 'k', at: said.arrivedAt, said },
    { me: said.from.personId, members: [] },
    words,
    isFirst,
  ).open
}

it.each([true, false])('offers to read what was written, and to listen to what was recorded, first: %s', (isFirst) => {
  for (const what of [{ kind: 'story' }, { kind: 'reply' }, { kind: 'story', sideOf: ID }]) {
    expect(opens({ ...what, isWritten: true }, isFirst)).toBe('Read it now')
    // A server from before says nothing of it either.
    expect(opens(what, isFirst)).toBe('Listen now')
  }
  // AI reads a question aloud to whoever was asked.
  expect(opens({ kind: 'question' }, isFirst)).toBe('Hear it')
})
