import { expect, it, vi } from 'vitest'
import { inMessage, takeOut } from '../../web/src/flows'
import type { InMessage, Picked } from '../../web/src/flows'
import { VOICE } from '../support/flows'

const picked = (key: string, kind: Picked['kind']): Picked => ({ key, kind, file: new File([key], key) })
const EMPTY: InMessage = { recorder: { is: 'empty', tooShort: false }, words: '', files: [] }
const FULL: InMessage = {
  recorder: { is: 'recorded', recording: VOICE, seconds: 40 },
  words: '  That is the house\nin Thanjavur ',
  files: [picked('page', 'page'), picked('film', 'video'), picked('one', 'picture'), picked('two', 'picture')],
}

it('everything that goes is said, always in the same order, and nothing else', () => {
  expect(inMessage(EMPTY)).toEqual([])
  expect(inMessage(FULL)).toEqual([
    { is: 'voice', seconds: 40 },
    { is: 'words', words: 'That is the house in Thanjavur' },
    { is: 'picture', keys: ['one', 'two'] },
    { is: 'video', keys: ['film'] },
    { is: 'page', keys: ['page'] },
  ])
})

it('spaces are no words, and what is still being recorded isn’t in it yet', () => {
  expect(inMessage({ ...EMPTY, words: ' \n ' })).toEqual([])
  expect(inMessage({ ...EMPTY, recorder: { is: 'recording', seconds: 3, secondsLeft: 57 } })).toEqual([])
})

it('a recording from an earlier day may not know how long it is', () => {
  expect(inMessage({ ...EMPTY, recorder: { is: 'recorded', recording: VOICE } })).toEqual([
    { is: 'voice', seconds: null },
  ])
})

it('taking one out leaves all the others', () => {
  const flow = { recordAgain: vi.fn(), write: vi.fn(), remove: vi.fn() }
  const [voice, words, pictures] = inMessage(FULL)
  if (!voice || !words || !pictures) throw new Error('Something is missing')
  takeOut(flow, pictures)
  expect(flow.remove.mock.calls).toEqual([['one'], ['two']])
  expect([flow.recordAgain, flow.write].map(({ mock }) => mock.calls.length)).toEqual([0, 0])
  takeOut(flow, voice)
  expect(flow.recordAgain).toHaveBeenCalledOnce()
  takeOut(flow, words)
  expect(flow.write.mock.calls).toEqual([['']])
  expect(flow.remove).toHaveBeenCalledTimes(2)
})
