import type { CircleId, Member, PersonId, ReadingId, Turn, TurnId } from '@anvaya/shared'
import { expect, it, vi } from 'vitest'
import { createStoriesAloud, readableOf, soonReadableOf } from '../../web/src/flows/story-aloud'
import { fakeSound, no, scripted, yes } from '../support/flows'

const circleId = 'family' as CircleId
const me = 'me' as PersonId
const paati = 'paati' as PersonId
const story = { turnId: 'story' as TurnId, language: 'ta-IN' as const, isMine: false }
const mine = { ...story, isMine: true }
const READ = 'read' as ReadingId

const reading = (more: object = {}) => ({
  ...{ id: 'read', circleId, what: { kind: 'story', turnId: 'story' }, language: 'ta-IN', status: 'ready' },
  ...{ voice: { kind: 'standard' }, askedBy: { personId: me, name: 'Arjun' }, madeByAi: true },
  ...{ url: 'https://files.test/read', expiresAt: null, ...more },
})
const list = (...items: unknown[]) => yes({ items, next: null })
const answered = (granted: boolean) => yes({ items: [{ kind: 'ai_processing', granted, changedAt: '' }] })
const TALE = reading({ id: 'tale', what: { kind: 'tale', taleId: 'squirrel' } })

async function open(answers = {}) {
  const backend = scripted({
    ...{ seeProfile: yes({ id: me }), seeVoice: yes({ voice: null }), seeReadings: list(TALE) },
    ...{ askForReading: yes(reading()), seeReading: yes(reading()), deleteReading: yes({}), ...answers },
  })
  const sound = fakeSound()
  const flow = createStoriesAloud({ call: backend.call, circleId, sound: () => sound })
  await flow.open()
  const page = () => {
    const now = flow.now()
    if (now.show !== 'ready') throw new Error(now.show)
    return now.data
  }
  const sent = () => backend.asked.find(({ name }) => name === 'askForReading')?.input
  return { ...backend, flow, page, sent, sound }
}

it('asks for nothing by itself, and shows only what was made of stories', async () => {
  const { flow, page, times } = await open({ seeReadings: list(TALE, reading()) })
  expect(page().readings.map(({ reading: { id } }) => id)).toEqual(['read'])
  expect(page()).toMatchObject({ hasLent: false, doing: { is: 'nothing' } })
  flow.kept.look(false)
  expect(times('askForReading')).toBe(0)
  flow.close()
})

it('has it read in the standard voice, in the language of its teller, once for two taps', async () => {
  const { flow, page, sent, answers, times } = await open()
  answers.seeReadings = list(reading())
  await Promise.all([flow.ask(story, 'standard'), flow.ask(story, 'standard')])
  expect(times('askForReading')).toBe(1)
  expect(sent()).toEqual({ circleId, what: { kind: 'story', turnId: 'story' }, language: 'ta-IN', voiceOf: null })
  expect(page()).toMatchObject({ doing: { is: 'asked', turnId: 'story', inStandard: false } })
  expect(page().readings).toHaveLength(1)
  flow.close()
})

it('has only one’s own story read in one’s own voice, and says when it came in the standard one', async () => {
  const { flow, page, sent, times } = await open()
  await flow.ask(story, 'own')
  expect(times('askForReading')).toBe(0)
  await flow.ask(mine, 'own')
  expect(sent()).toMatchObject({ voiceOf: me })
  expect(page().doing).toEqual({ is: 'asked', turnId: 'story', inStandard: true })
  flow.close()
})

it.each([
  ['family', true],
  ['work', false],
])('knows whether one’s voice is lent to this circle: lent to %s', async (id, hasLent) => {
  const voice = { mediaId: 'sample', circles: [{ id, name: 'A' }], agreedAt: '' }
  const { flow, page } = await open({ seeVoice: yes({ voice }) })
  expect(page().hasLent).toBe(hasLent)
  flow.close()
})

it.each([
  ['invalid_request', 'not_this_one'],
  ['offline', 'offline'],
  ['not_found', 'not_found'],
  ['internal', 'failed'],
])('says beside the story why it can’t be read: %s', async (error, why) => {
  const { flow, page } = await open({ askForReading: no(error) })
  await flow.ask(story, 'standard')
  expect(page().doing).toEqual({ is: 'refused', turnId: 'story', why })
  flow.close()
})

it.each([
  ['they never answered about AI', mine, yes({ items: [] }), 'needs_my_yes'],
  ['they said no to AI', mine, answered(false), 'needs_my_yes'],
  ['they said yes, so it is something else', mine, answered(true), 'not_this_one'],
  ['nobody can tell just now', mine, no('offline'), 'not_this_one'],
])('tells only the teller that their own yes is missing: %s', async (_, whose, seeConsents, why) => {
  const { flow, page, times } = await open({ askForReading: no('invalid_request'), seeConsents })
  expect(times('seeConsents')).toBe(0)
  await flow.ask(whose, 'standard')
  expect(page().doing).toEqual({ is: 'refused', turnId: 'story', why })
  flow.close()
})

it('never hints to anybody else that the teller hasn’t said yes to AI', async () => {
  // Whoever looks hasn’t said yes either. That says nothing about this story, so it isn’t even looked up.
  const { flow, page, times } = await open({ askForReading: no('invalid_request'), seeConsents: answered(false) })
  await flow.ask(story, 'standard')
  expect(page().doing).toEqual({ is: 'refused', turnId: 'story', why: 'not_this_one' })
  expect(times('seeConsents')).toBe(0)
  flow.close()
})

it('still shows what was asked for here when the list doesn’t reach that far, until it is deleted', async () => {
  const { flow, page, answers } = await open()
  await flow.ask(story, 'standard')
  expect(page().readings).toMatchObject([{ reading: { id: 'read' }, mayDelete: true }])
  await vi.waitUntil(() => !page().isResting)
  answers.seeReading = no('not_found')
  await flow.remove(READ)
  expect(page().readings).toEqual([])
  expect(page().doing).toEqual({ is: 'nothing' })
  flow.close()
})

it('rests when a new one comes in above the others, and goes on saying what came of it', async () => {
  const { flow, page, answers, times } = await open({ seeReadings: list(reading()) })
  await flow.ask(mine, 'own')
  expect(page()).toMatchObject({ doing: { is: 'asked', inStandard: true }, isResting: false })
  answers.seeReadings = list(reading({ id: 'new' }), reading())
  flow.kept.look(true)
  await vi.waitUntil(() => page().readings.length === 2)
  expect(page()).toMatchObject({ doing: { is: 'asked', inStandard: true }, isResting: true })
  await flow.remove('new' as ReadingId)
  await flow.ask(story, 'standard')
  expect([times('deleteReading'), times('askForReading')]).toEqual([0, 1])
  await vi.waitUntil(() => !page().isResting)
  await flow.remove('new' as ReadingId)
  expect(times('deleteReading')).toBe(1)
  flow.close()
})

it('says beside its story when a reading couldn’t be deleted', async () => {
  const { flow, page } = await open({ seeReadings: list(reading()), deleteReading: no('offline') })
  await flow.remove(READ)
  expect(page().doing).toEqual({ is: 'refused', turnId: 'story', why: 'offline' })
  expect(page().readings).toHaveLength(1)
  flow.close()
})

it('plays it, and is quiet at once when it is gone', async () => {
  const { flow, page, answers, sound } = await open({ seeReadings: list(reading()) })
  void flow.play(READ)
  await expect.poll(() => page().sound.is).toBe('playing')
  expect(sound.src).toBe('https://files.test/read')
  answers.seeReadings = list()
  await flow.open()
  expect(page().sound).toEqual({ is: 'quiet' })
  expect(sound.isPlaying).toBe(false)
  flow.close()
})

it('offers a story that has words, is open, and whose teller is still here', () => {
  const told = { id: 'story', author: { personId: paati, name: 'Kamala' }, text: 'It rained.' } as unknown as Turn
  const members = [{ id: paati, language: 'ta-IN' }] as Member[]
  const none = { is: 'not_allowed' } as const
  const spoken = { ...told, text: null }
  const ready = (...lines: never[]) => ({ is: 'ready' as const, language: 'ta-IN', lines })
  expect(readableOf({ story: told, words: none }, members, me)).toEqual(story)
  expect(readableOf({ story: told, words: none }, members, paati)).toEqual(mine)
  expect(readableOf({ story: spoken, words: ready({} as never) }, members, me)).toEqual(story)
  for (const words of [none, { is: 'waiting' } as const, ready()])
    expect(readableOf({ story: spoken, words }, members, me)).toBeNull()
  const held = { ...told, check: { status: 'held' } } as Turn
  expect(readableOf({ story: held, words: none }, members, me)).toBeNull()
  expect(readableOf({ story: told, words: none }, [], me)).toBeNull()
  expect(readableOf({ story: null, words: none }, members, me)).toBeNull()
})

it('knows a recording whose words are still coming, and one whose words never came', () => {
  const told = { id: 'story', author: { personId: paati, name: 'Kamala' }, text: null } as unknown as Turn
  const members = [{ id: paati, language: 'ta-IN' }] as Member[]
  const is = (words: object, more: object = {}) =>
    soonReadableOf({ story: { ...told, ...more }, words: words as never }, members, me)
  expect(is({ is: 'waiting' })).toEqual({ is: 'coming' })
  expect(is({ is: 'ready', language: 'ta-IN', lines: [{}] })).toEqual({ is: 'ready', story })
  expect(is({ is: 'not_allowed' }, { text: 'It rained.' })).toEqual({ is: 'ready', story })
  for (const why of ['failed', 'daily_limit', 'too_long', 'unknown_length', 'not_allowed'])
    expect(is({ is: why })).toEqual({ is: 'never' })
  expect(is({ is: 'ready', language: 'ta-IN', lines: [] })).toEqual({ is: 'never' })
  // Not open yet, or its teller has left: nothing about it, whatever its words do.
  expect(is({ is: 'waiting' }, { check: { status: 'held' } })).toBeNull()
  expect(soonReadableOf({ story: told, words: { is: 'waiting' } }, [], me)).toBeNull()
  expect(soonReadableOf({ story: null, words: { is: 'waiting' } }, members, me)).toBeNull()
})
