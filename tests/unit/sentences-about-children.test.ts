import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { allSaid, isAboutAChild } from '../support/about-children'
import type { Said } from '../support/about-children'
import noted from '../support/about-children.json'

/**
 * A sentence about a child is new or different only with an owner's yes. `about-children.json` has each as it is now, with
 * the day of that yes, or that it was there before this list. Only an owner's own yes makes a day.
 */
const WAS_THERE = 'was there before'
/** Of all that were there before, word for word. So none of them changes unseen, and none is added. */
const FINGERPRINT = '0dc601d7c8437b0173c67798e7be40b2a4a218b0ba0113817a1b6b9172fd634e'
const WHAT_TO_DO =
  'Ask an owner. Then note it in tests/support/about-children.json with the day of their yes, never as there before'

/** By where it stands, and what it says there. */
const notes = z.record(z.string(), z.union([z.literal(WAS_THERE), z.iso.date()])).parse(noted)
const lineOf = ({ at, en }: Said) => `${at}: ${en}`
const said = allSaid()

describe('the sentences about children', () => {
  it('are all noted, so that a new or different one is seen', () => {
    const unknown = said
      .filter(isAboutAChild)
      .map(lineOf)
      .filter((line) => !(line in notes))
    expect(unknown, WHAT_TO_DO).toEqual([])
  })

  it('are noted only while they are said, word for word', () => {
    const now = new Set(said.map(lineOf))
    expect(Object.keys(notes).filter((line) => !now.has(line))).toEqual([])
  })

  it('that were there before are the same ones, word for word', () => {
    const before = Object.keys(notes).filter((line) => notes[line] === WAS_THERE)
    const fingerprint = createHash('sha256').update(before.toSorted().join('\n')).digest('hex')
    expect(fingerprint, `${WHAT_TO_DO}. When one of them is only gone, this is the new fingerprint`).toBe(FINGERPRINT)
  })
})

describe('a sentence', () => {
  it.each([
    ['anywhere.at.all', 'My child is in this'],
    ['anywhere.at.all', 'Two parents decide'],
    ['anywhere.at.all', 'Say the nickname'],
    ['places.whose.asked', '{who} has been asked.'],
    ['takenDown.refused', 'It stays yours.'],
    ['children.trouble.full', 'You have enough. Remove one first.'],
  ])('is about a child at %s: %s', (at, en) => {
    expect(isAboutAChild({ at, en })).toBe(true)
  })

  it.each([
    ['circle.title', 'Your circles'],
    ['children.save', 'Save'],
    ['children.trouble.offline', 'No connection. Please try again.'],
  ])('is not at %s: %s', (at, en) => {
    expect(isAboutAChild({ at, en })).toBe(false)
  })
})
