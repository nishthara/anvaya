import { describe, expect, it } from 'vitest'
import { createHome } from '../../web/src/flows/home'
import { no, scripted, yes } from '../support/flows'

const PAATI = { id: 'paati', name: 'Kamala', language: 'en-IN', joined: true }
const FAMILY = {
  ...{ id: 'family', name: 'Raman family', members: [], pinned: null, lastArrivedAt: null },
  hasNew: false,
}
const at = (hour: number) => `2026-12-26T${String(hour).padStart(2, '0')}:00:00.000Z`
const said = (kind: string, hour: number) => ({ kind, turnId: `${kind}-${String(hour)}`, arrivedAt: at(hour) })
const came = (kind: 'post' | 'letter' | 'memory', hour: number, about: object = {}) => ({
  ...{ id: `${kind}-${String(hour)}`, kind, arrivedAt: at(hour), from: { personId: 'arjun', name: 'Arjun' } },
  ...{ circles: [{ id: 'family', name: 'Raman family' }], private: false, isNew: true },
  ...{ post: null, letter: null, memory: null, turn: null, [kind]: { to: null } },
  ...about,
})
const onlyForHer = (hour: number) => came('letter', hour, { circles: [], letter: { to: { personId: 'paati' } } })

interface There {
  news?: object[]
  timeline?: object[]
  next?: string | null
  circle?: object
  more?: object
}
async function homeWith({ news = [], timeline = [], next = null, circle = {}, more = {} }: There) {
  const backend = scripted({
    ...{ seeProfile: yes(PAATI), seeCircles: yes({ items: [{ ...FAMILY, ...circle }], next: null }) },
    ...{ seeNews: yes({ items: news, next: null }), seeTimeline: yes({ items: timeline, next }), ...more },
  })
  const flow = createHome(backend.call)
  await flow.open()
  const state = flow.now()
  if (state.show !== 'ready') throw new Error(`It shows ${state.show}`)
  const { first, others, isMore, isNothing } = state.data.whatsNew
  return { first: first?.key ?? null, others: others.map(({ key }) => key), isMore, isNothing }
}

describe('what is new on home', () => {
  it('has one thing first: an answer, a question, a letter only for them, and then what came last', async () => {
    const timeline = [came('post', 9), came('memory', 8), onlyForHer(5)]
    const news = [said('reply', 7), said('question', 4), said('story', 3)]
    const all = await homeWith({ news, timeline })
    expect(all).toMatchObject({ first: 'story-3', others: ['question-4', 'letter-5', 'post-9'], isMore: true })
    expect(await homeWith({ news: news.slice(0, 2), timeline })).toMatchObject({ first: 'question-4' })
    expect(await homeWith({ news: news.slice(0, 1), timeline })).toMatchObject({ first: 'letter-5' })
    const rest = await homeWith({ news: news.slice(0, 1), timeline: timeline.slice(0, 2) })
    expect(rest).toEqual({ first: 'post-9', others: ['memory-8', 'reply-7'], isMore: false, isNothing: false })
  })

  it('leaves out what they have opened, and what was said, which the news has already', async () => {
    const timeline = [came('post', 9, { isNew: false }), came('post', 8), { ...came('post', 7), post: null, turn: {} }]
    expect(await homeWith({ news: [said('story', 7)], timeline })).toMatchObject({
      first: 'story-7',
      others: ['post-8'],
    })
  })

  it('is nothing only when that is sure', async () => {
    const isNothing = async (there: There) => (await homeWith(there)).isNothing
    expect(await isNothing({ timeline: [came('post', 9, { isNew: false })] })).toBe(true)
    expect(await isNothing({ timeline: [came('post', 9)] })).toBe(false)
    expect(await isNothing({ news: [said('reply', 9)] })).toBe(false)
    expect(await isNothing({ circle: { hasNew: true } })).toBe(false)
    // There is more than home has looked at, or home couldn't look.
    expect(await isNothing({ timeline: [came('post', 9, { isNew: false })], next: 'older' })).toBe(false)
    expect(await isNothing({ more: { seeTimeline: no('internal') } })).toBe(false)
  })
})
