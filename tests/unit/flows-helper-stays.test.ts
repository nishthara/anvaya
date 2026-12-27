import { describe, expect, it } from 'vitest'
import type { HelperOffer } from '../../web/src/flows/helper-state'
import { stillThere } from '../../web/src/flows/helper-state'
import { no, scripted, yes } from '../support/flows'

const MEERA = { kind: 'letter', personId: 'meera', name: 'Meera', circleId: 'home', circleName: 'Home' }
const person = { is: 'person', ...MEERA } as unknown as HelperOffer
const choice = {
  is: 'choice',
  choices: ['meera', 'other'].map((personId) => ({ personId, name: 'Meera', circleName: 'Home' })),
} as unknown as HelperOffer
const letter = { kind: 'letter', letterId: 'l1', from: 'Arjun' }
const story = { kind: 'story', turnId: 't1', threadId: 'thread1', from: 'Raman' }
const things = { is: 'things', things: [letter, story] } as unknown as HelperOffer
const circle = (...ids: string[]) => yes({ items: [{ id: 'home', members: ids.map((id) => ({ id })) }], next: null })
const news = (...turnIds: string[]) =>
  yes({ items: turnIds.map((turnId) => ({ turnId, threadId: 'thread1' })), next: null })

describe('when something was taken away, somewhere', () => {
  it('what it understood stays, as long as it is still there', async () => {
    const { call } = scripted({ seeCircles: circle('meera', 'other'), seeLetter: yes({}), seeNews: news('t1') })
    for (const offer of [person, choice, things]) expect(await stillThere(call, offer)).toBe(offer)
  })

  it('somebody who has left that circle goes', async () => {
    const { call } = scripted({ seeCircles: circle('other') })
    expect(await stillThere(call, person)).toEqual({ is: 'ways' })
    expect(await stillThere(call, choice)).toMatchObject({ is: 'choice', choices: [{ personId: 'other' }] })
  })

  it('a letter or a story that was taken away goes, and the other stays', async () => {
    const { call, answers } = scripted({ seeLetter: no('not_found'), seeNews: news('t1') })
    expect(await stillThere(call, things)).toEqual({ is: 'things', things: [story] })
    answers.seeNews = news()
    expect(await stillThere(call, things)).toEqual({ is: 'ways' })
  })

  it('nothing stays when nobody can say', async () => {
    const { call } = scripted({})
    for (const offer of [person, choice, things]) expect(await stillThere(call, offer)).toEqual({ is: 'ways' })
  })
})
