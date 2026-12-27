import { expect, it } from 'vitest'
import { asks, says } from '../support/gatherings'
import { must } from '../support/people'
import { readingsIn } from '../support/readings'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('read')
/** A copy needs at least three seconds. */
const talksLonger = () => new Promise((resolve) => setTimeout(resolve, 4500))
/** There before the page is. What was read aloud is known long after the story is shown, if ever. */
const SLOW = `{
  const real = window.fetch
  window.fetch = async (...asked) => {
    const { pathname } = new URL(asked[0].url ?? asked[0], location.href)
    if (window.isCutOff && pathname.includes('/readings')) throw new TypeError('No connection')
    if (pathname.endsWith('/readings')) await new Promise((resolve) => setTimeout(resolve, 1500))
    // Whoever looks has lent their voice too. That gives them no say over somebody else's story.
    if (window.lentTo && pathname.endsWith('/me/voice')) {
      const voice = { mediaId: crypto.randomUUID(), circles: [window.lentTo], agreedAt: new Date().toISOString() }
      return Response.json({ voice })
    }
    const answer = await real(...asked)
    if (pathname.endsWith('/readings')) window.isKnown = true
    return answer
  }
}`
/** Whether the button took a tap when it was first seen, and half a second and more later. */
const TAKES_A_TAP = `new Promise((said) => {
  const takes = () => document.querySelector('[data-step="aloud.delete"]')?.ariaDisabled !== 'true'
  const look = () => {
    if (!document.querySelector('[data-step="aloud.delete"]')) return requestAnimationFrame(look)
    const atFirst = takes()
    setTimeout(() => said([atFirst, takes()].join()), 900)
  }
  look()
})`
/** What was read is answered only once the test says so. */
const READINGS_LAST = `{
  const real = window.fetch
  const said = new Promise((resolve) => { window.readingsAnswer = resolve })
  window.fetch = async (...asked) => {
    if (new URL(asked[0].url ?? asked[0], location.href).pathname.endsWith('/readings')) await said
    return real(...asked)
  }
}`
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
  /** On a small phone with large letters. */
  const heightOfButton = async () => {
    await arjun.holds(360, 640)
    await arjun.needsLetters(24)
    const height = await arjun.tab.run(`document.querySelector('[data-step="story.read"]').offsetHeight`)
    await arjun.needsLetters(16)
    await arjun.holds(390, 844)
    return height
  }
  const playing = () => arjun.tab.run(`document.querySelector('[data-step="aloud.play"]').ariaLabel`)

  /** Where the first button below it stands, before and after everything is known. */
  const staysPut = async (phone: typeof arjun, below: string) => {
    await phone.sees('story.read')
    const at = () =>
      phone.tab.run(
        `Math.round(document.querySelector('[data-step="${below}"]').getBoundingClientRect().top + scrollY)`,
      )
    expect(await phone.tab.run('window.isKnown === true')).toBe(false)
    const before = await at()
    await expect.poll(() => phone.tab.run('window.isKnown === true'), { timeout: 10_000 }).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(await at()).toBe(before)
  }
  for (const phone of [arjun, paati]) {
    await phone.tab.ask('Page.enable')
    await phone.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: SLOW })
  }

  await arjun.open(`${origin}/`)
  await arjun.taps('home.new-answer')
  await staysPut(arjun, 'listen.yes-its-them')
  // The connection breaks just as the page opens.
  const cutOff = await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.isCutOff = true; window.lentTo = ${JSON.stringify({ id: circle.id, name: circle.name })}`,
  })
  await arjun.open(`${origin}/threads/${thread.id}`)
  await expect.poll(() => arjun.says('story.read')).toContain('Try again')
  const whileCutOff = await heightOfButton()
  await arjun.tab.run('window.isCutOff = false')
  await arjun.taps('story.read')
  await arjun.sees('story.read-standard')
  // It isn't theirs, so nothing says that there is another way.
  expect(await arjun.isThere('story.read-own')).toBe(false)
  expect(await arjun.says('story.read')).toBe('Read it to me')
  // The longer words need a second line there, and its place is kept.
  expect(await heightOfButton()).toBe(whileCutOff)
  expect(await readingsIn(call, circle)).toEqual([])
  await arjun.tab.ask('Page.removeScriptToEvaluateOnNewDocument', cutOff)

  await arjun.open(`${origin}/threads/${thread.id}`)
  await arjun.sees('story.read')
  await expect.poll(() => arjun.tab.run('window.isKnown === true'), { timeout: 10_000 }).toBe(true)
  await arjun.sees('story.read')
  expect(await readingsIn(call, circle)).toEqual([])
  await told('Arjun', 'can have the story read')
  await arjun.taps('story.read')
  await arjun.sees('aloud.play')
  expect(await labels(arjun)).toContain('Read by AI in a standard voice')
  expect(await arjun.isThere('story.read-standard')).toBe(false)
  await arjun.taps('aloud.play')
  await expect.poll(playing).toBe('Stop')
  await arjun.sees('aloud.made-voice')
  await told('Arjun', 'hears it, and reads that AI made it')
  await fitsLargeLetters(arjun)
  expect(await readingsIn(call, circle)).toHaveLength(1)

  await arjun.tab.run('window.isCutOff = true')
  await arjun.taps('aloud.delete')
  await arjun.sees('story.trouble')
  expect(await arjun.says('story.trouble')).toContain('No connection')
  await arjun.tab.run('window.isCutOff = false')

  // Once it is deleted, a new one costs money again. So the next tap shows the choice, and asks for nothing by itself.
  await arjun.taps('aloud.delete')
  await arjun.sees('story.read-standard')
  await arjun.taps('story.read')
  await expect.poll(() => arjun.isThere('story.read-standard'), { timeout: 10_000 }).toBe(false)
  await arjun.taps('story.read')
  await arjun.sees('story.read-standard')
  expect(await readingsIn(call, circle)).toEqual([])
  await arjun.taps('story.read-standard')
  await arjun.sees('aloud.play')

  // Before the voice is lent, nothing offers it. What Arjun had read is there without paying again.
  await paati.open(`${origin}/`)
  await paati.taps('circle.open')
  await paati.taps('circle.card')
  await paati.sees('story.read')
  await staysPut(paati, 'mine.delete')
  expect(await paati.isThere('aloud.play')).toBe(false)
  await paati.taps('story.read')
  await paati.sees('aloud.play')
  expect(await paati.isThere('story.read-standard')).toBe(false)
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
  await paati.taps('story.read')
  await paati.sees('story.read-own')
  await told('Kamala', 'can have it in a copy of her voice')
  await fitsLargeLetters(paati)
  expect(await readingsIn(call, circle)).toHaveLength(1)
  await paati.taps('story.read-own')
  await expect.poll(() => labels(paati), { timeout: 20_000 }).toContain('Made by AI in a copy of your voice')
  expect(await paati.isThere('story.read-own')).toBe(false)
  await told('Kamala', 'has it, and reads that it is a copy')
}, 180_000)

it('what comes after Paati tapped early takes no tap for a moment, because it comes under a finger', async () => {
  const { origin, other: paati } = played()
  await paati.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: READINGS_LAST })
  await paati.open(`${origin}/`)
  await paati.taps('circle.open')
  await paati.taps('circle.card')
  await paati.taps('story.read')
  // Switched off, until it is known what was read.
  const isOff = `document.querySelector('[data-step="story.read-standard"]')?.disabled`
  await expect.poll(() => paati.tab.run(isOff)).toBe(true)
  await paati.tab.run(`window.tookATap = ${TAKES_A_TAP}; window.readingsAnswer()`)
  expect(await paati.tab.run('window.tookATap')).toBe('false,true')
}, 60_000)
