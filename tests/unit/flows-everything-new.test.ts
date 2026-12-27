import type { EndpointName } from '@anvaya/shared'
import { describe, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createEverythingNew } from '../../web/src/flows/everything-new'
import { no, scripted, yes } from '../support/flows'

const PAATI = { id: 'paati', name: 'Kamala', language: 'en-IN', joined: true }
const FAMILY = { id: 'family', name: 'Raman family', members: [], pinned: null, lastArrivedAt: null, hasNew: true }
const at = (hour: number) => `2026-12-26T${String(hour).padStart(2, '0')}:00:00.000Z`
const said = (kind: string, hour: number) => ({ kind, turnId: `${kind}-${String(hour)}`, arrivedAt: at(hour) })
const came = (hour: number, about: object = {}) => ({
  ...{ id: `post-${String(hour)}`, kind: 'post', arrivedAt: at(hour), from: { personId: 'arjun', name: 'Arjun' } },
  ...{ circles: [], private: false, isNew: true, post: {}, letter: null, memory: null, turn: null, ...about },
})

interface There {
  news: object[]
  timeline: object[]
}
/** Two at a time of each, as the backend would. */
function backendWith(there: There) {
  const pageOf = (all: object[]) => (input: unknown) => {
    const from = Number((input as { before?: string }).before ?? 0)
    return yes({ items: all.slice(from, from + 2), next: from + 2 < all.length ? String(from + 2) : null })
  }
  const { call: other, answers } = scripted({
    ...{ seeProfile: yes(PAATI), seeCircles: yes({ items: [FAMILY], next: null }) },
  })
  const asked: { name: string; input: object }[] = []
  const call = ((name: EndpointName, input: never) => {
    asked.push({ name, input })
    if (name in answers) return other(name, input)
    return Promise.resolve(pageOf(name === 'seeNews' ? there.news : there.timeline)(input))
  }) as Call
  return { call, answers, asked }
}
async function opened(there: There) {
  const backend = backendWith(there)
  const flow = createEverythingNew({ call: backend.call, everyMs: 10_000 })
  await flow.open()
  const shown = () => {
    const state = flow.now()
    if (state.show !== 'ready') throw new Error(`It shows ${state.show}`)
    return { keys: state.data.things.map(({ key }) => key), more: state.data.more }
  }
  return { ...backend, flow, shown }
}

describe('everything new', () => {
  it('is what was said and what was shared in one list, the newest first', async () => {
    const { flow, shown, asked } = await opened({ news: [said('question', 6)], timeline: [came(9), came(3)] })
    expect(shown()).toEqual({ keys: ['post-9', 'question-6', 'post-3'], more: 'none' })
    expect(asked.find(({ name }) => name === 'seeTimeline')?.input).toMatchObject({ unopened: true })
    flow.close()
  })

  it('keeps an old question however much has come since, and nothing older is there before what is between', async () => {
    const timeline = [9, 8, 7, 6, 5].map((hour) => came(hour))
    const { flow, shown } = await opened({ news: [said('question', 1)], timeline })
    expect(shown()).toEqual({ keys: ['post-9', 'post-8'], more: 'there' })
    await flow.more()
    expect(shown()).toEqual({ keys: ['post-9', 'post-8', 'post-7', 'post-6'], more: 'there' })
    await flow.more()
    expect(shown()).toEqual({ keys: ['post-9', 'post-8', 'post-7', 'post-6', 'post-5', 'question-1'], more: 'none' })
    flow.close()
  })

  it('goes on in both lists, with none missed or twice', async () => {
    const news = [10, 7, 4, 1].map((hour) => said('story', hour))
    const timeline = [9, 8, 3, 2].map((hour) => came(hour))
    const { flow, shown } = await opened({ news, timeline })
    for (let n = 0; n < 4 && shown().more === 'there'; n += 1) await flow.more()
    const all = ['story-10', 'post-9', 'post-8', 'story-7', 'story-4', 'post-3', 'post-2', 'story-1']
    expect(shown()).toEqual({ keys: all, more: 'none' })
    flow.close()
  })

  it('leaves out what they have opened, and what it can’t name', async () => {
    const timeline = [came(9, { isNew: false }), came(8, { post: null, turn: {} })]
    const { flow, shown } = await opened({ news: [], timeline })
    expect(shown()).toEqual({ keys: [], more: 'none' })
    flow.close()
  })

  it('tries again when older ones didn’t come', async () => {
    const { flow, shown, answers } = await opened({ news: [], timeline: [9, 8, 7].map((hour) => came(hour)) })
    answers.seeTimeline = no('internal')
    await flow.more()
    expect(shown()).toEqual({ keys: ['post-9', 'post-8'], more: 'failed' })
    delete answers.seeTimeline
    await flow.more()
    expect(shown()).toEqual({ keys: ['post-9', 'post-8', 'post-7'], more: 'none' })
    flow.close()
  })

  it('says that it couldn’t look when either has no answer', async () => {
    for (const name of ['seeNews', 'seeTimeline'] as const) {
      const { call, answers } = backendWith({ news: [], timeline: [] })
      answers[name] = no('internal')
      const flow = createEverythingNew({ call, everyMs: 10_000 })
      await flow.open()
      expect(flow.now().show).toBe('failed')
      flow.close()
    }
  })

  it('looks again while it is open', async () => {
    vi.useFakeTimers()
    const there = { news: [], timeline: [came(8)] }
    const { flow, shown } = await opened(there)
    there.timeline.unshift(came(9))
    await vi.advanceTimersByTimeAsync(10_000)
    expect(shown().keys).toEqual(['post-9', 'post-8'])
    flow.close()
    vi.useRealTimers()
  })
})
