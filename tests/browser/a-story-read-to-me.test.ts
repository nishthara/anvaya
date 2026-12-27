import { expect, it } from 'vitest'
import { asks, says } from '../support/gatherings'
import { must } from '../support/people'
import { readingsIn } from '../support/readings'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('read')
/** A copy needs at least three seconds. */
const talksLonger = () => new Promise((resolve) => setTimeout(resolve, 4500))
const STORY = 'It rained all night, and in the morning the mango tree was full of birds.'

it('Arjun has a story read aloud, and only Paati, who told it, can have it in her own voice', async () => {
  const all = played()
  const { origin, arjun, other: paati, told } = all
  const { call, circle, paati: paatis } = await arjunAndPaati(all)
  const { id } = must(await paatis('seeProfile', {}))
  must(await paatis('setConsent', { kind: 'ai_processing', granted: true }))
  const { thread } = must(await asks(call, circle, { id }, 'What was it like after the rain?'))
  await says(paatis, thread.id, STORY)
  const labels = (phone: typeof arjun) =>
    phone.tab.run(`[...document.querySelectorAll('[data-step="aloud.made-voice"]')].map((one) => one.innerText).join()`)
  const playing = () => arjun.tab.run(`document.querySelector('[data-step="aloud.play"]').ariaLabel`)

  await arjun.taps('home.new-answer')
  await arjun.sees('story.read')
  // It isn't theirs, so nothing says that there is another way.
  expect(await arjun.isThere('story.read-own')).toBe(false)
  expect(await readingsIn(call, circle)).toEqual([])
  await told('Arjun', 'can have the story read')
  await arjun.taps('story.read')
  await arjun.sees('aloud.play')
  expect(await labels(arjun)).toContain('Read by AI in a standard voice')
  expect(await arjun.isThere('story.read')).toBe(false)
  await arjun.taps('aloud.play')
  await expect.poll(playing).toBe('Stop')
  await arjun.sees('aloud.made-voice')
  await told('Arjun', 'hears it, and reads that AI made it')
  await fitsLargeLetters(arjun)
  expect(await readingsIn(call, circle)).toHaveLength(1)

  // Before the voice is lent, nothing offers it. What Arjun had read is there without paying again.
  await paati.open(`${origin}/`)
  await paati.taps('circle.open')
  await paati.taps('circle.card')
  await paati.sees('aloud.play')
  expect(await paati.isThere('story.read')).toBe(false)
  expect(await paati.isThere('story.read-own')).toBe(false)
  await paati.open(`${origin}/`)
  await paati.taps('me.open')
  await paati.taps('voice.open')
  await paati.taps('voice.record')
  await paati.sees('voice.stop')
  await talksLonger()
  await paati.taps('voice.stop')
  await paati.sees('voice.play-back')
  await paati.taps('voice.circle')
  await paati.taps('voice.agree')
  await paati.taps('voice.lend')
  await paati.sees('voice.lent')

  await paati.open(`${origin}/`)
  await paati.taps('circle.open')
  await paati.taps('circle.card')
  await paati.sees('story.read-own')
  await told('Kamala', 'can have it in a copy of her voice')
  await fitsLargeLetters(paati)
  expect(await readingsIn(call, circle)).toHaveLength(1)
  await paati.taps('story.read-own')
  await expect.poll(() => labels(paati), { timeout: 20_000 }).toContain('Made by AI in a copy of your voice')
  expect(await paati.isThere('story.read-own')).toBe(false)
  await told('Kamala', 'has it, and reads that it is a copy')
}, 180_000)
