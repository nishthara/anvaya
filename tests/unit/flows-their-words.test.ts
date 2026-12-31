import type { Turn } from '@anvaya/shared'
import { describe, expect, it } from 'vitest'
import { asRead, asSaidIn, createAsOpened, withTheirs } from '../../web/src/flows/their-words'

const read = (text: string) => ({ text, url: 'https://files.test/read', expiresAt: '2030-01-01T00:00:00Z' })
const turn = (id: string, more: object = {}) =>
  ({ id, kind: 'question', text: 'Why?', readAloud: null, ...more }) as Turn

describe('what was said to somebody, in their language', () => {
  it('is marked, with what was typed beside it, only when AI made other words of it', () => {
    expect(asRead(turn('q', { readAloud: read('ஏன்?') }))).toEqual({ text: 'ஏன்?', isByAi: true, original: 'Why?' })
    expect(asRead(turn('q', { text: null, readAloud: read('ஏன்?') }))).toMatchObject({ isByAi: true, original: null })
    for (const readAloud of [null, read('Why?')])
      expect(asRead(turn('q', { readAloud }))).toEqual({ text: 'Why?', isByAi: false, original: null })
  })

  it('is nothing at all when only photos came', () => {
    const only = turn('s', { text: 'Load this page again', readAloud: read('Load'), hasOnlyFiles: true })
    const { turns } = asSaidIn({ id: 't', turns: [turn('q'), only] } as never)
    expect(turns).toEqual([turn('q'), { ...only, text: null, readAloud: null }])
  })

  it('stays as it was when the page was opened, and goes at once when it was taken back', () => {
    const asOpened = createAsOpened()
    const [late, there] = [turn('q'), turn('r', { readAloud: read('நன்றி') })]
    expect([asOpened(late), asOpened(there)]).toEqual([late, there])
    expect(asOpened({ ...late, readAloud: read('ஏன்?') }).readAloud).toBeNull()
    expect(asOpened({ ...there, readAloud: null }).readAloud).toBeNull()
    expect(createAsOpened()({ ...late, readAloud: read('ஏன்?') }).readAloud).toEqual(read('ஏன்?'))
  })

  it('comes from whoever else was asked the same, and from nobody who was asked something else', () => {
    const [appas, paatis] = [turn('q1'), turn('q2', { readAloud: read('ஏன்?') })]
    expect(withTheirs(appas, [appas, paatis]).readAloud).toEqual(read('ஏன்?'))
    expect(withTheirs(turn('q3', { text: 'When?' }), [appas, paatis]).readAloud).toBeNull()
    const spoken = turn('q4', { text: null })
    expect(withTheirs(spoken, [spoken, { ...paatis, text: null }]).readAloud).toBeNull()
  })
})
