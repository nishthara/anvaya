import { describe, expect, it } from 'vitest'
import type { ChildCirclesPage, ChildCirclesState } from '../../web/src/flows'
import { partsOfChild } from '../../web/src/flows/childs-page'

const ready = { show: 'ready' } as const
const places = (more: Partial<ChildCirclesPage> = {}): ChildCirclesState => ({
  show: 'ready',
  data: {
    child: { id: 'k', name: 'Kuttima', ageBand: '4-6' } as ChildCirclesPage['child'],
    ...{ places: [], other: null, mayAsk: [], isWorking: false, trouble: null, ...more },
  },
})
const arjun = { personId: 'arjun', name: 'Arjun' } as ChildCirclesPage['mayAsk'][number]
const of = (about: ChildCirclesState, more: Partial<Parameters<typeof partsOfChild>[0]> = {}) =>
  partsOfChild({ places: about, newHere: ready, phones: ready, ...more })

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
    for (const show of ['offline', 'failed', 'not_found', 'gone'] as const)
      expect(of({ show })).toMatchObject({ is: 'there', otherParent: false, end: null })
  })
})

describe('a part that does not come', () => {
  it('is said, and the others stay', () => {
    expect(of(places(), { newHere: { show: 'offline' } })).toMatchObject({ is: 'there', missing: 'offline' })
    expect(of(places(), { phones: { show: 'not_found' } })).toMatchObject({ is: 'there', missing: 'failed' })
    expect(of({ show: 'failed' }, { phones: { show: 'offline' } })).toMatchObject({ missing: 'offline' })
  })

  it('keeps all of it back only while it loads, or a button moves away from under a finger', () => {
    expect(of({ show: 'loading' }).is).toBe('loading')
    expect(of(places(), { newHere: { show: 'loading' } }).is).toBe('loading')
    expect(of(places(), { phones: { show: 'loading' } }).is).toBe('loading')
  })

  it('asks them to sign in again once any part says so, also while another still loads', () => {
    expect(of({ show: 'signed_out' }).is).toBe('signed_out')
    expect(of({ show: 'loading' }, { phones: { show: 'signed_out' } }).is).toBe('signed_out')
  })
})
