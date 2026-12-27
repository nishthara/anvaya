import { describe, expect, it } from 'vitest'
import type { ChildCirclesPage, ChildCirclesState } from '../../web/src/flows'
import { partsOfChild, workTogether } from '../../web/src/flows/childs-page'

const ready = { show: 'ready' } as const
const places = (more: Partial<ChildCirclesPage> = {}): ChildCirclesState => ({
  show: 'ready',
  data: {
    child: { id: 'k', name: 'Kuttima', ageBand: '4-6' } as ChildCirclesPage['child'],
    ...{ places: [], other: null, mayAsk: [], isWorking: false, isResting: false, trouble: null, ...more },
  },
})
const arjun = { personId: 'arjun', name: 'Arjun' } as ChildCirclesPage['mayAsk'][number]
const of = (about: ChildCirclesState, more: Partial<Parameters<typeof partsOfChild>[0]> = {}) =>
  partsOfChild({ places: about, newHere: ready, phones: ready, shelf: ready, wasThere: false, ...more })

describe('what a parent finds on the page of their child', () => {
  it('says nothing of another parent where there is none, nor anybody to ask', () => {
    expect(of(places())).toEqual({ is: 'there', otherParent: false, end: 'remove', missing: null })
  })

  it('has whom to ask, or whoever was asked, and they can still remove it', () => {
    expect(of(places({ mayAsk: [arjun] }))).toMatchObject({ otherParent: true, end: 'remove' })
    expect(of(places({ other: { ...arjun, hasAgreed: false } }))).toMatchObject({ otherParent: true, end: 'remove' })
  })

  it('lets nobody remove it alone while another looks after it too', () => {
    expect(of(places({ other: { ...arjun, hasAgreed: true } }))).toMatchObject({ otherParent: true, end: 'step_back' })
  })

  it('offers no end while nobody knows whether there is another parent', () => {
    for (const show of ['offline', 'failed'] as const)
      expect(of({ show })).toMatchObject({ is: 'there', otherParent: false, end: null })
  })
})

describe('a part that does not come', () => {
  it('is said, and the others stay', () => {
    expect(of(places(), { newHere: { show: 'offline' } })).toMatchObject({ is: 'there', missing: 'offline' })
    expect(of(places(), { phones: { show: 'failed' } })).toMatchObject({ is: 'there', missing: 'failed' })
    expect(of(places(), { shelf: { show: 'failed' } })).toMatchObject({ is: 'there', missing: 'failed' })
    expect(of({ show: 'failed' }, { phones: { show: 'offline' } })).toMatchObject({ missing: 'offline' })
  })

  it('keeps all of it back only while it loads, or a button moves away from under a finger', () => {
    expect(of({ show: 'loading' }).is).toBe('loading')
    expect(of(places(), { newHere: { show: 'loading' } }).is).toBe('loading')
    expect(of(places(), { phones: { show: 'loading' } }).is).toBe('loading')
    expect(of(places(), { shelf: { show: 'loading' } }).is).toBe('loading')
  })

  it('loads again in its own place once the page was there, so nothing typed or opened goes', () => {
    const wasThere = true
    expect(of(places(), { wasThere, newHere: { show: 'loading' } })).toMatchObject({ is: 'there', missing: 'loading' })
    expect(of({ show: 'loading' }, { wasThere, phones: { show: 'offline' } })).toMatchObject({
      ...{ is: 'there', end: null, missing: 'loading' },
    })
    expect(of({ show: 'gone' }, { wasThere }).is).toBe('gone')
    expect(of({ show: 'signed_out' }, { wasThere }).is).toBe('signed_out')
  })

  it('asks them to sign in again once any part says so, also while another still loads', () => {
    expect(of({ show: 'signed_out' }).is).toBe('signed_out')
    expect(of({ show: 'loading' }, { phones: { show: 'signed_out' } }).is).toBe('signed_out')
  })

  it('takes the whole page with it once the child isn’t theirs any more, as when they stepped back elsewhere', () => {
    expect(of({ show: 'gone' })).toEqual({ is: 'gone' })
    expect(of({ show: 'not_found' })).toEqual({ is: 'not_found' })
    expect(of(places(), { phones: { show: 'gone' }, newHere: { show: 'loading' } })).toEqual({ is: 'gone' })
    expect(of(places(), { shelf: { show: 'gone' } })).toEqual({ is: 'gone' })
  })
})

describe('the circles and whoever is new there', () => {
  const newHere = (isWorking: boolean, isResting = false) => ({
    show: 'ready' as const,
    data: { asks: [], others: [], did: null, trouble: null, isWorking, isResting },
  })

  it('rest while the other one rests, and aren’t off for that, or a keyboard would lose its place', () => {
    for (const [hers, theirs] of [
      [true, false],
      [false, true],
    ] as const)
      expect(workTogether(places({ isResting: hers }), newHere(false, theirs))).toMatchObject([
        { data: { isWorking: false, isResting: true } },
        { data: { isWorking: false, isResting: true } },
      ])
  })

  it('take no tap while the other one moves, because each pushes the other', () => {
    for (const [hers, theirs] of [
      [true, false],
      [false, true],
    ] as const)
      expect(workTogether(places({ isWorking: hers }), newHere(theirs))).toMatchObject([
        { data: { isWorking: true } },
        { data: { isWorking: true } },
      ])
    expect(workTogether(places(), newHere(false))).toMatchObject([
      { data: { isWorking: false } },
      { data: { isWorking: false } },
    ])
    expect(workTogether({ show: 'loading' }, newHere(false))).toEqual([{ show: 'loading' }, newHere(false)])
  })
})
