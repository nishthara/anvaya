import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createOurWords, createStoryWords } from '../../web/src/flows/kept-words'
import { createPlayer } from '../../web/src/flows/player'
import { fakeSound, no, scripted, yes } from '../support/flows'

const word = (id: string, more: object = {}) => ({
  ...{ id, turnId: 's1', text: 'murukku', meaning: 'a crisp snack', startMs: 400, endMs: 900, mine: false },
  ...more,
})
const words = (items: object[]) => yes({ items, next: null })
const play = yes({ url: 'https://files.test/s1' })
const seeCircle = yes({ id: 'home', name: 'Raman family', members: [] })
const said = { at: 1, text: 'murukku', startMs: 400, endMs: 900 }

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('a word in a story', () => {
  async function open(answers: object = {}) {
    const backend = scripted({ ourWords: words([word('other', { turnId: 's2' })]), play, seeCircle, ...answers })
    const sound = fakeSound()
    const needs = { call: backend.call, sound: () => sound, circleId: 'home' as never, turnId: 's1' as never }
    const flow = createStoryWords(needs)
    await flow.open()
    const seen = () => {
      const now = flow.now()
      if (now.show !== 'ready') throw new Error(`It shows ${now.show}`)
      return now.data
    }
    return { backend, sound, flow, seen }
  }

  it('plays exactly that word when it is tapped, and opens it', async () => {
    const { sound, flow, seen } = await open()
    expect(seen().tapped).toBeNull()
    void flow.tap(said)
    await vi.advanceTimersByTimeAsync(0)
    expect(seen()).toMatchObject({ circle: 'Raman family', tapped: { ...said, kept: null } })
    expect([sound.isPlaying, sound.currentTime]).toEqual([true, 0.4])
    flow.close()
    expect(sound.isPlaying).toBe(false)
  })

  it('is kept for everybody once, and can be let go', async () => {
    const { backend, flow, seen } = await open({ keepWord: yes(word('w1', { mine: true })) })
    void flow.tap(said)
    backend.answers.ourWords = words([word('w1', { mine: true })])
    await Promise.all([flow.keep(), flow.keep()])
    expect(backend.asked.filter(({ name }) => name === 'keepWord')).toEqual([
      { name: 'keepWord', input: { turnId: 's1', word: 1 } },
    ])
    expect(seen()).toMatchObject({ tapped: { kept: { id: 'w1', mine: true } }, doing: { is: 'nothing' } })

    backend.answers.letWordGo = yes({ done: true })
    backend.answers.ourWords = words([word('w1')])
    await flow.letGo()
    expect(backend.asked).toContainEqual({ name: 'letWordGo', input: { wordId: 'w1' } })
    // Somebody else keeps it too.
    expect(seen()).toMatchObject({ tapped: { kept: { id: 'w1', mine: false } } })
    flow.close()
  })

  it('without a connection it isn’t called kept', async () => {
    const { flow, seen } = await open({ keepWord: no('offline') })
    void flow.tap(said)
    await flow.keep()
    expect(seen()).toMatchObject({ tapped: { kept: null }, doing: { is: 'refused', why: 'offline' } })
    flow.leave()
    expect(seen()).toMatchObject({ tapped: null, doing: { is: 'nothing' } })
    flow.close()
  })
})

describe('our words', () => {
  it('has each once, plays it, and lets go only one’s own', async () => {
    const all = [word('w1', { mine: true }), word('w2')]
    const backend = scripted({ ourWords: words(all), letWordGo: yes({ done: true }), play, seeCircle })
    const flow = createOurWords({ call: backend.call, sound: fakeSound, circleId: 'home' as never })
    await flow.open()
    expect(flow.now()).toMatchObject({ show: 'ready', data: { words: [{ id: 'w1' }, { id: 'w2' }] } })
    await flow.letGo('w2' as never)
    expect(backend.times('letWordGo')).toBe(0)
    backend.answers.ourWords = words([word('w2')])
    await flow.letGo('w1' as never)
    expect(flow.now()).toMatchObject({ data: { words: [{ id: 'w2' }], doing: { is: 'nothing' } } })
    flow.close()
  })
})

describe('playing a part of a recording', () => {
  it('begins and ends where it is told to', async () => {
    const sound = fakeSound()
    const player = createPlayer(() => sound)
    const played = player.play('w1', 'https://files.test/s1', { startMs: 400, endMs: 900 })
    await vi.advanceTimersByTimeAsync(0)
    expect([sound.isPlaying, sound.currentTime]).toEqual([true, 0.4])
    sound.currentTime = 0.89
    await vi.advanceTimersByTimeAsync(20)
    expect(sound.isPlaying).toBe(true)
    sound.currentTime = 0.9
    await vi.advanceTimersByTimeAsync(20)
    expect(await played).toBe('ended')
    expect([sound.isPlaying, player.now()]).toEqual([false, { is: 'quiet' }])
  })
})
