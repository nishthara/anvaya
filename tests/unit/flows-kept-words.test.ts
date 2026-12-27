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

async function openStory(answers: object = {}) {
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

describe('a word in a story', () => {
  it('plays exactly that word when it is tapped, and opens it', async () => {
    const { backend, sound, flow, seen } = await openStory()
    // A page may have many stories, so nothing is asked before the first tap.
    expect(backend.asked).toEqual([])
    void flow.tap(said)
    await vi.advanceTimersByTimeAsync(0)
    expect(seen()).toMatchObject({ circle: 'Raman family', tapped: { ...said, kept: null } })
    expect([sound.isPlaying, sound.currentTime]).toEqual([true, 0.4])
    flow.close()
    expect(sound.isPlaying).toBe(false)
  })

  it('is kept for everybody once, and can be let go', async () => {
    const { backend, flow, seen } = await openStory({ keepWord: yes(word('w1', { mine: true })) })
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
    const { flow, seen } = await openStory({ keepWord: no('offline') })
    void flow.tap(said)
    await vi.advanceTimersByTimeAsync(0)
    await flow.keep()
    expect(seen()).toMatchObject({ tapped: { kept: null }, doing: { is: 'refused', why: 'offline' } })
    flow.leave()
    expect(seen()).toMatchObject({ tapped: null, doing: { is: 'nothing' } })
    flow.close()
  })
})

describe('what goes wrong with a word', () => {
  it('without a connection it doesn’t open, and the next tap tries again', async () => {
    const { backend, flow, seen } = await openStory({ ourWords: no('offline') })
    void flow.tap(said)
    await vi.advanceTimersByTimeAsync(0)
    expect(flow.now()).toEqual({ show: 'offline' })
    backend.answers.ourWords = words([])
    void flow.tap(said)
    await vi.advanceTimersByTimeAsync(0)
    expect(seen()).toMatchObject({ tapped: said })
    flow.close()
  })

  it('a refusal stays with its own word, also when it comes late', async () => {
    let answers: (result: unknown) => void = () => undefined
    const late = new Promise((resolve) => {
      answers = resolve
    })
    const { flow, seen } = await openStory({ keepWord: late })
    void flow.tap(said)
    await vi.advanceTimersByTimeAsync(0)
    const keeping = flow.keep()
    void flow.tap({ ...said, at: 2, text: 'patti' })
    answers(no('offline'))
    await keeping
    expect(seen()).toMatchObject({ tapped: { at: 2 }, doing: { is: 'nothing' } })
    flow.close()
  })

  it('says it when the phone wants one more tap', async () => {
    const { sound, flow, seen } = await openStory()
    sound.refuses = 'NotAllowedError'
    await flow.tap(said)
    expect(seen().sound).toEqual({ is: 'failed', what: '1', why: 'tap_again' })
    flow.close()
  })
})

describe('our words', () => {
  it('stops one that is still being made ready', async () => {
    const backend = scripted({ ourWords: words([word('w1')]), play: no('still_working'), seeCircle })
    const flow = createOurWords({ call: backend.call, sound: fakeSound, circleId: 'home' as never })
    await flow.open()
    void flow.play(word('w1') as never)
    await vi.advanceTimersByTimeAsync(0)
    expect(flow.now()).toMatchObject({ data: { sound: { is: 'loading', what: 'w1', gettingReady: true } } })
    flow.quiet()
    expect(flow.now()).toMatchObject({ data: { sound: { is: 'quiet' } } })
    flow.close()
  })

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
    // The next one has moved up, so its button rests for a moment.
    expect(flow.now()).toMatchObject({ data: { words: [{ id: 'w2' }], doing: { is: 'nothing' }, isResting: true } })
    await vi.advanceTimersByTimeAsync(500)
    expect(flow.now()).toMatchObject({ data: { isResting: false } })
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
