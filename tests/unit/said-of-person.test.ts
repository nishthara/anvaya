import type { PersonId } from '@anvaya/shared'
import { describe, expect, it } from 'vitest'
import { whatFollows } from '../../api/src/core/safety/said-of-person'
import type { AllSaid, SaidOnce } from '../../api/src/core/safety/said-of-person'

const [SURESH, KAVYA] = ['suresh', 'kavya'] as unknown as [PersonId, PersonId]
const [NAME, PICTURE] = ['name', 'picture']
const said = (by: PersonId | null, category: SaidOnce['category'], more: Partial<SaidOnce> = {}): SaidOnce => ({
  ...{ by, category, of: ['intimate', 'child_sexual'].includes(category) ? PICTURE : NAME },
  ...{ isAnswered: false, isAnew: true, isHeard: false, ...more },
})
const follows = (all: SaidOnce[], more: Partial<AllSaid> = {}) =>
  whatFollows({
    prints: 'name picture whole',
    said: all,
    isClosed: false,
    isPictureLet: false,
    asked: [],
    isKept: false,
    ...more,
  })

/** SPEC 22.5, all in one place. */
describe('what follows from what people say of a name and the picture beside it', () => {
  it('that a picture is about a child is heard and kept at once, and nothing closes', () => {
    const heard = { closes: null, tells: [{ part: PICTURE, about: 'child_sexual' }], ofAChild: [SURESH], suspect: [] }
    expect(follows([said(SURESH, 'child_sexual'), said(SURESH, 'other')])).toEqual(heard)
    expect(follows([said(SURESH, 'child_sexual', { of: NAME })])).toMatchObject({ closes: null, tells: [] })
  })
  it.each(['intimate', 'other'] as const)('nothing, from one person alone: %s', (one) => {
    const all = [said(SURESH, one), said(SURESH, 'other')]
    expect(follows(all)).toEqual({ closes: null, tells: [], ofAChild: [], suspect: [] })
  })
  it('the admins hear one threat, and nothing closes', () => {
    expect(follows([said(SURESH, 'threats')])).toMatchObject({
      closes: null,
      tells: [{ part: NAME, about: 'threats' }],
    })
  })
  it('two close it, and each part is told by itself', () => {
    expect(follows([said(SURESH, 'threats'), said(KAVYA, 'child_sexual')])).toEqual({
      closes: 'two',
      tells: [
        { part: NAME, about: 'threats' },
        { part: PICTURE, about: 'child_sexual' },
      ],
      ofAChild: [KAVYA],
      suspect: [KAVYA],
    })
  })
  it('somebody who has gone counts, but not twice for a name and a picture', () => {
    expect(follows([said(null, 'child_sexual'), said(KAVYA, 'other')])).toMatchObject({
      closes: 'two',
      ofAChild: [null],
    })
    expect(follows([said(null, 'intimate'), said(null, 'other')])).toMatchObject({ closes: null, tells: [] })
  })
  it('what was answered before a yes closes nothing, but the admins hear what is about a child', () => {
    const before = said(KAVYA, 'other', { isAnswered: true, isAnew: false })
    const child = said(SURESH, 'child_sexual')
    expect(follows([before, child])).toMatchObject({ closes: null, ofAChild: [SURESH], suspect: [] })
    expect(follows([{ ...before, isAnew: true }, child])).toMatchObject({ closes: 'two', ofAChild: [SURESH] })
    expect(follows([{ ...before, isAnew: true }, child], { isPictureLet: true })).toMatchObject({ closes: null })
  })
  it('what waits for its own answer stays closed after a yes to the other of the two', () => {
    expect(follows([], { isKept: true })).toEqual({ closes: 'waits', tells: [], ofAChild: [], suspect: [] })
    expect(follows([], { isKept: true, isClosed: true }).closes).toBe('admin')
  })
  it('what one person said before a yes to the other of the two closes nothing either', () => {
    const before = said(KAVYA, 'other', { isAnew: false })
    expect(follows([before, said(SURESH, 'intimate')])).toMatchObject({ closes: null, tells: [{ part: PICTURE }] })
  })
  it('an answer about a child is not asked for twice', () => {
    const all = [said(SURESH, 'child_sexual', { isAnswered: true, isHeard: true }), said(KAVYA, 'other')]
    expect(follows(all)).toEqual({ closes: null, tells: [], ofAChild: [], suspect: [] })
  })
  it("an admin's no comes before all of it", () => {
    expect(follows([], { isClosed: true }).closes).toBe('admin')
  })
})
