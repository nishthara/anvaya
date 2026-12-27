import { afterEach, describe, expect, it, vi } from 'vitest'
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
  it('is the newest first, whatever it is, and at most three more', async () => {
    const timeline = [came('post', 9), came('memory', 8), onlyForHer(5)]
    const news = [said('reply', 7), said('question', 4), said('story', 3)]
    const all = await homeWith({ news, timeline })
    expect(all).toEqual({
      first: 'post-9',
      others: ['memory-8', 'reply-7', 'letter-5'],
      isMore: true,
      isNothing: false,
    })
    const less = await homeWith({ news: news.slice(1), timeline: timeline.slice(2) })
    expect(less).toEqual({ first: 'letter-5', others: ['question-4', 'story-3'], isMore: false, isNothing: false })
  })

  it('leads on to everything new when a question has slipped off, and when there is more news', async () => {
    const timeline = [9, 8, 7, 6].map((hour) => came('post', hour))
    const all = await homeWith({ news: [said('question', 5)], timeline })
    expect([all.first, ...all.others]).not.toContain('question-5')
    expect(all.isMore).toBe(true)
    const more = await homeWith({ news: [said('story', 5)], more: { seeNews: yes({ items: [], next: 'older' }) } })
    expect(more).toMatchObject({ isMore: true, isNothing: false })
  })

  it('leaves out what they have opened, and what was said, which the news has already', async () => {
    const timeline = [came('post', 9, { isNew: false }), came('post', 8), { ...came('post', 7), post: null, turn: {} }]
    expect(await homeWith({ news: [said('story', 7)], timeline })).toMatchObject({
      first: 'post-8',
      others: ['story-7'],
    })
  })

  it('leads to everything new whenever not everything new is surely here', async () => {
    const isMore = async (there: There) => (await homeWith(there)).isMore
    const [timeline, news] = [[came('post', 9)], [said('story', 7)]]
    expect(await isMore({ timeline, news, circle: { hasNew: true } })).toBe(false)
    expect(await isMore({ timeline, next: 'older' })).toBe(true)
    expect(await isMore({ news, more: { seeTimeline: no('internal') } })).toBe(true)
    expect(await isMore({ circle: { hasNew: true } })).toBe(true)
    expect(await isMore({})).toBe(false)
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

describe('asking for what is new', () => {
  afterEach(() => {
    vi.useRealTimers()
  })
  const TEN_MINUTES = 600_000
  const answers = {
    ...{ seeProfile: yes(PAATI), seeCircles: yes({ items: [FAMILY], next: null }) },
    ...{ seeNews: yes({ items: [], next: null }), seeTimeline: yes({ items: [], next: null }) },
  }

  it('happens when home opens and when something changed, not over and over', async () => {
    vi.useFakeTimers()
    const { call, answers: now, asked, times } = scripted({ ...answers })
    const flow = createHome(call, 10_000)
    await flow.open()
    await vi.advanceTimersByTimeAsync(TEN_MINUTES)
    expect(times('seeCircles')).toBe(61)
    expect(times('seeTimeline')).toBe(1)
    expect(asked.find(({ name }) => name === 'seeTimeline')?.input).toMatchObject({ unopened: true })

    now.seeTimeline = yes({ items: [came('post', 9)], next: null })
    flow.kept.look(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(flow.now()).toMatchObject({ data: { whatsNew: { first: { key: 'post-9' } } } })
    // It stays there while home looks at the rest again.
    await vi.advanceTimersByTimeAsync(TEN_MINUTES)
    expect(flow.now()).toMatchObject({ data: { whatsNew: { first: { key: 'post-9' } } } })
    expect(times('seeTimeline')).toBe(2)
    flow.close()
  })

  it('happens again soon when there was no answer, and when a change comes meanwhile', async () => {
    vi.useFakeTimers()
    const { call, answers: now, times } = scripted({ ...answers, seeTimeline: no('internal') })
    const flow = createHome(call, 10_000)
    await flow.open()
    now.seeTimeline = yes({ items: [], next: null })
    await vi.advanceTimersByTimeAsync(10_000)
    expect(flow.now()).toMatchObject({ data: { whatsNew: { isNothing: true } } })
    expect(times('seeTimeline')).toBe(2)

    flow.kept.look(false)
    flow.kept.look(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(times('seeTimeline')).toBe(4)
    flow.close()
  })
})
