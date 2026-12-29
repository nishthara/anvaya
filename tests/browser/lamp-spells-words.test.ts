import { afterAll, expect, it, vi } from 'vitest'
import { arjunStartsACircle, must } from '../support/people'
import { SECRETS } from '../support/sarvam'
import { readsEverything } from './support/contrast'
import { fitsLargeLetters } from './support/family'
import { asksAnswersListens } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

/** Stands in for Sarvam, and only for spelling a word. No request leaves this machine for it. */
const real = globalThis.fetch
vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
  const { origin, pathname } = new URL(input instanceof Request ? input.url : input)
  if (origin !== 'https://api.sarvam.ai') return real(input, init)
  return pathname === '/transliterate'
    ? Response.json({ transliterated_text: 'pal' })
    : Response.json({}, { status: 404 })
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const played = playsWithTwoPhones('lamp spells words', { settings: { ...SECRETS, AI_SPELLING: 'sarvam' } })
const LOOKS = { timeout: 10_000 }
/** Everything in the card that says in which language it is. */
const IN_ITS_LANGUAGE = `[...document.querySelectorAll('[data-step="words.card"] [lang]')].map((one) => [one.lang, one.innerText])`

it('Arjun, who reads no Tamil letters, taps a Tamil word and reads how it sounds, below the word itself', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  await asksAnswersListens({ origin, arjun, appa, told: () => Promise.resolve() })
  const [thread] = must(await call('seeThreads', { circleId: circle.id })).items
  const threadId = thread?.id as never
  const kept = async () =>
    must(await call('seeThread', { threadId })).turns.flatMap((turn) => turn.understanding?.wordsWorthKeeping ?? [])
  await expect.poll(kept, LOOKS).toContainEqual({ word: 1, meaning: 'tooth', spelling: 'pal' })

  await arjun.open(`${origin}/threads/${String(threadId)}`)
  await arjun.sees('words.suggested')
  await told('Arjun', 'sees the story')
  await arjun.taps('words.suggested')
  await arjun.sees('words.card')
  await arjun.sees('words.spelled')
  expect(await arjun.tab.run(IN_ITS_LANGUAGE)).toEqual(
    expect.arrayContaining([
      ['ta-IN', 'பல்'],
      ['ta-Latn', 'pal'],
    ]),
  )
  await arjun.tab.run(`document.querySelector('[data-step="words.card"]').scrollIntoView({ block: 'center' })`)
  await told('Arjun', 'reads how it sounds')
  await fitsLargeLetters(arjun)
  expect((await readsEverything(arjun.tab, '[data-step="words.card"]')).bad).toEqual([])

  // A word that nobody spelled has only itself.
  await arjun.taps('words.close')
  await arjun.taps('words.word')
  await arjun.sees('words.card')
  expect(await arjun.isThere('words.spelled')).toBe(false)
}, 180_000)
