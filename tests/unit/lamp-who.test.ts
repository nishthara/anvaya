import type { PersonId } from '@anvaya/shared'
import { expect, it } from 'vitest'
import { lookOf } from '../../web-lamp/src/puppets/who'
import { isQuiet } from '../../web-lamp/src/quiet'

const who = (callName: string | null, id = 'a') => lookOf({ id: id as PersonId, callName }).figure
const people = Array.from({ length: 1000 }, (_, n) => `person-${String(n)}`)
const isAnybody = { head: expect.any(String) as string, body: expect.any(String) as string }

it.each([
  ['Appa', 'father'],
  ['amma', 'mother'],
  ['Thatha', 'grandfather'],
  ['Paati', 'grandmother'],
  ['Kamala Paati', 'grandmother'],
  ['அம்மா', 'mother'],
  ['दादी', 'grandmother'],
])('shows %s as they are called', (callName, figure) => {
  expect(who(callName)).toBe(figure)
})

it('never guesses from a name, or from a word that means different people in different families', () => {
  // A grandfather in Hindi, and an elder brother in Bengali.
  for (const callName of [null, 'Arjun', 'Lakshmi', 'Dada']) expect(who(callName)).toEqual(isAnybody)
})

it('draws the same person the same way, whenever it is asked', () => {
  expect(who(null, 'somebody')).toEqual(who(null, 'somebody'))
})

it('draws people in many ways, each about as often, and never as a child', () => {
  const often = new Map<string, number>()
  for (const id of people) {
    expect(who(null, id)).toEqual(isAnybody)
    const figure = Object.values(who(null, id)).join(' ')
    often.set(figure, (often.get(figure) ?? 0) + 1)
  }
  expect(often.size).toBe(60)
  expect(Math.max(...often.values())).toBeLessThan(40)
})

it.each(['/circles/a/care', '/report?kind=turn', '/admin', '/me/close', '/circles/a/delete', '/me/voice'])(
  'draws nobody on %s',
  (address) => {
    expect(isQuiet(address)).toBe(true)
  },
)

it.each(['/', '/circles/a', '/threads/a/tell', '/talk', '/children/a'])('draws people on %s', (address) => {
  expect(isQuiet(address)).toBe(false)
})
