import { afterEach, describe, expect, it, vi } from 'vitest'
import { createReplies } from '../../web/src/flows/replies'
import { no, scripted, yes } from '../support/flows'

const PHOTO = { kind: 'post' as const, id: 'p1' as never }
const reply = (id: string, text = id) => ({ id, text, at: '2026-12-30T05:00:00.000Z', author: { personId: 'paati' } })
const page = (ids: string[], next: string | null = null) => yes({ items: ids.map((id) => reply(id)), next })
const EVERY_MS = 1000

async function opened(answers: object = {}) {
  const backend = scripted({ seeReplies: page(['a', 'b']), deletePost: yes({ done: true }), ...answers })
  const flow = createReplies(backend.call, PHOTO, 'home' as never, EVERY_MS)
  await flow.open()
  const data = () => {
    const now = flow.now()
    return now.show === 'ready' ? now.data : null
  }
  const lines = () => data()?.lines.map(({ id, reply: still, by }) => (still ? id : `${id} ${by ?? 'gone'}`))
  return { backend, flow, data, lines }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('what is said under a photo', () => {
  it('stands there with the oldest first, for one circle', async () => {
    const { backend, lines, data } = await opened()
    expect(lines()).toEqual(['a', 'b'])
    expect(data()).toMatchObject({ more: 'none', isSomebodyNew: false, doing: 'nothing', trouble: null })
    expect(backend.asked[0]).toEqual({ name: 'seeReplies', input: { circleId: 'home', ...PHOTO } })
  })

  it('counts as opened once it is before them, and what waits only when they show it', async () => {
    const { flow, backend } = await opened()
    const marks = () => backend.asked.filter(({ name }) => name === 'markSeen')
    expect(marks()).toEqual([{ name: 'markSeen', input: { what: PHOTO } }])
    backend.answers.seeReplies = page(['a', 'b', 'c'])
    await flow.open()
    expect(marks()).toHaveLength(1)
    flow.showNew()
    expect(marks()).toHaveLength(2)
    const nothingThere = await opened({ seeReplies: page([]) })
    expect(nothingThere.backend.asked.map(({ name }) => name)).toEqual(['seeReplies'])
  })

  it('stays as it is when somebody replies, until they ask for it', async () => {
    const { flow, backend, lines, data } = await opened()
    backend.answers.seeReplies = page(['a', 'b', 'c'])
    await flow.open()
    expect(lines()).toEqual(['a', 'b'])
    expect(data()?.isSomebodyNew).toBe(true)
    flow.showNew()
    expect(lines()).toEqual(['a', 'b', 'c'])
    expect(data()?.isSomebodyNew).toBe(false)
  })

  it('says that somebody replied also when nobody had before', async () => {
    const { flow, backend, lines, data } = await opened({ seeReplies: page([]) })
    expect(lines()).toEqual([])
    backend.answers.seeReplies = page(['a'])
    await flow.open()
    expect(data()).toMatchObject({ lines: [], isSomebodyNew: true })
  })

  it('has the earlier ones on top once they are asked for, and none of them counts as new', async () => {
    const { flow, backend, lines, data } = await opened({ seeReplies: page(['c', 'd'], 'c') })
    expect(data()?.more).toBe('there')
    backend.answers.seeReplies = page(['a', 'b'])
    await flow.more()
    expect(lines()).toEqual(['a', 'b', 'c', 'd'])
    expect(data()).toMatchObject({ more: 'none', isSomebodyNew: false })
    expect(backend.asked.at(-1)?.input).toEqual({ circleId: 'home', ...PHOTO, before: 'c' })
  })

  it('says so when the earlier ones don’t come, and keeps what is there', async () => {
    const { flow, backend, lines, data } = await opened({ seeReplies: page(['c'], 'c') })
    backend.answers.seeReplies = no('offline')
    await flow.more()
    expect(lines()).toEqual(['c'])
    expect(data()?.more).toBe('failed')
  })

  it('shows the words anew once a check is over, in the same place', async () => {
    const { flow, backend, data } = await opened()
    backend.answers.seeReplies = yes({ items: [reply('a', 'Now it can be read'), reply('b')], next: null })
    await flow.open()
    expect(data()?.lines[0]?.reply?.text).toBe('Now it can be read')
  })
})

const at = (n: number) => new Date(Date.UTC(2026, 11, 30, 5, n)).toISOString()
const those = (from: number, to: number, next: string | null) => {
  const items = Array.from({ length: to - from + 1 }, (_, i) => ({
    ...reply(`r${String(from + i)}`),
    at: at(from + i),
  }))
  return yes({ items, next })
}

describe('more replies than one page', () => {
  it('keeps the way to the earlier ones when one goes, and calls none of them new', async () => {
    const { flow, backend, lines, data } = await opened({ seeReplies: those(2, 21, 'r2') })
    backend.answers.seeReplies = those(1, 20, null)
    await flow.remove('r21' as never)
    await flow.open()
    expect(data()).toMatchObject({ isSomebodyNew: false, more: 'there' })
    expect(lines()?.[0]).toBe('r2')
    await flow.more()
    expect(data()).toMatchObject({ isSomebodyNew: false, more: 'none' })
    expect(lines()?.slice(0, 2)).toEqual(['r1', 'r2'])
    expect(lines()?.at(-1)).toBe('r21 deleted')
  })

  it('loses none from sight when so many come that the first moves to another page', async () => {
    const { flow, backend, lines, data } = await opened({ seeReplies: those(1, 20, null) })
    backend.answers.seeReplies = those(2, 21, 'r2')
    await flow.open()
    expect(lines()?.[0]).toBe('r1')
    expect(data()?.isSomebodyNew).toBe(true)
  })

  it('says that there is a new one, also when it was sent before what is there and opened only now', async () => {
    const { flow, backend, data } = await opened({ seeReplies: those(2, 3, null) })
    backend.answers.seeReplies = those(1, 3, null)
    await flow.open()
    expect(data()).toMatchObject({ isSomebodyNew: true, more: 'none' })
    flow.showNew()
    expect(data()?.lines[0]?.id).toBe('r1')
  })
})

describe('a reply that goes', () => {
  it('leaves its place when somebody else took it away, and never says who or why', async () => {
    const { flow, backend, lines } = await opened()
    backend.answers.seeReplies = page(['b'])
    await flow.open()
    expect(lines()).toEqual(['a gone', 'b'])
    flow.showNew()
    expect(lines()).toEqual(['b'])
  })

  it('says that it is deleted to whoever did it', async () => {
    const { flow, backend, lines } = await opened()
    backend.answers.seeReplies = page(['b'])
    expect(await flow.remove('a' as never)).toBe(true)
    await vi.waitFor(() => {
      expect(backend.times('seeReplies')).toBe(2)
    })
    expect(lines()).toEqual(['a deleted', 'b'])
    expect(backend.asked).toContainEqual({ name: 'deletePost', input: { postId: 'a' } })
  })

  it('is gone too when another phone of theirs was faster', async () => {
    const { flow, lines } = await opened({ deletePost: no('not_found') })
    expect(await flow.remove('a' as never)).toBe(true)
    expect(lines()?.[0]).toBe('a deleted')
  })

  it.each([
    ['offline', 'offline'],
    ['sign_in_required', 'signed_out'],
    ['internal', 'failed'],
  ])('at %s it is still there, and says %s beside that one', async (error, why) => {
    const { flow, lines, data } = await opened({ deletePost: no(error) })
    expect(await flow.remove('a' as never)).toBe(false)
    expect(lines()).toEqual(['a', 'b'])
    expect(data()).toMatchObject({ doing: 'nothing', trouble: { of: 'a', why } })
  })

  it('is asked for once, however often they tap', async () => {
    const { flow, backend } = await opened()
    await Promise.all([flow.remove('a' as never), flow.remove('a' as never)])
    expect(backend.times('deletePost')).toBe(1)
  })

  it('says that it is out of the circle to whoever took it out', async () => {
    const { flow, backend, lines } = await opened()
    backend.answers.seeReplies = page(['a'])
    flow.tookOut('b' as never)
    expect(lines()).toEqual(['a', 'b taken_out'])
  })
})

it.each([
  ['not_found', 'not_found'],
  ['offline', 'offline'],
  ['sign_in_required', 'signed_out'],
])('at %s it shows %s', async (error, show) => {
  const { flow } = await opened({ seeReplies: no(error) })
  expect(flow.now().show).toBe(show)
})
