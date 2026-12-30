import { expect, it, vi } from 'vitest'
import { must } from '../support/people'
import { readsEverything } from './support/contrast'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { movesIn, watchesMoves } from './support/moves'
import { choosesPicture } from './support/pictures'
import { talks } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const WORDS = 'That is the house in Thanjavur'
const SOON = { timeout: 10_000 }
/** What stands in the list, line by line. */
const LIST = `[...document.querySelectorAll('[data-step="post.in-it"]')].map((one) =>
  [...one.children].filter(({ localName }) => localName !== 'button').map(({ textContent }) => textContent).join(''))`
const CUT_SHORT = `[...document.querySelectorAll('.in-message .grow')].filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent)`
const BROKEN = `[...document.querySelectorAll('.in-message .grow:not(.one-line)')].filter(({ firstChild }) => [...firstChild.data.matchAll(/\\S+/gu)].some(({ 0: word, index }) => {
  const range = document.createRange()
  range.setStart(firstChild, index)
  range.setEnd(firstChild, index + word.length)
  return new Set([...range.getClientRects()].map((one) => Math.round(one.top))).size > 1
})).map((one) => one.textContent)`
const OUT_OF_SIGHT = `['post.takes-out', 'post.yes-out', 'post.keep-it'].filter((step) => {
  const { top, bottom } = document.querySelector('[data-step="' + step + '"]').getBoundingClientRect()
  return top < 0 || bottom > innerHeight
})`
const BEFORE_SEND = `document.querySelector('[data-step="post.send"]').previousElementSibling.dataset.step`
const TAMIL = `document.querySelector('[data-step="language.choose"][lang="ta-IN"]').click()`
const top = (step: string) => `document.querySelector('[data-step="${step}"]').getBoundingClientRect().top`
/** Until every frame that a tap brought about is over. */
const PRESSES_STOP = `document.querySelector('[data-step="post.stop"]').click()`
const RESTS = 'new Promise((done) => setTimeout(done, 700))'

// Tamil too, which nobody has read yet.
vi.stubEnv('UNCHECKED_LANGUAGES', '')
const played = playsWithTwoPhones('in-your-message')

it('Arjun sees all that is in the message, whichever way is open, and takes out what he likes', async () => {
  const play = played()
  const { origin, arjun, told } = play
  const { circle } = await arjunAndPaati(play)
  const list = () => arjun.tab.run(LIST)
  const says = (...lines: unknown[]) => expect.poll(list, SOON).toEqual(lines)
  const voice = expect.stringMatching(/^Your voice, 0:0\d$/) as string
  const place = (step: string) => arjun.tab.run(top(step))
  const rests = () => arjun.tab.run(RESTS)
  /** Does it, and says how far `step` went on the screen. Nobody sees less than a pixel. */
  const goes = async (step: string, does: () => Promise<unknown>) => {
    const before = Number(await place(step))
    await does()
    await rests()
    return Math.abs(Number(await place(step)) - before)
  }

  await watchesMoves(arjun.tab)
  await arjun.holds(360, 640)
  await arjun.open(`${origin}/post?circle=${circle.id}`)
  await arjun.sees('post.how', 'How?')
  expect(await arjun.isThere('post.message')).toBe(false)
  await told('Arjun', 'has nothing in it yet')
  await arjun.taps('post.record')
  await arjun.sees('post.stop')
  await talks()
  // What is under the finger stays there when the list comes.
  await arjun.sees('post.stop')
  expect(await goes('post.way-say', () => arjun.tab.run(PRESSES_STOP))).toBeLessThan(1)
  await says(voice)
  await arjun.sees('post.how', 'Add more')
  // One thing alone needs no line above "Send".
  expect(await arjun.isThere('post.goes-along')).toBe(false)
  await told('Arjun', 'has said it')

  await arjun.taps('post.way-picture')
  await says(voice)
  await arjun.sees('post.message')
  await told('Arjun', 'looks for a photo, and the voice is still there')
  expect(await goes('post.way-picture', () => arjun.tab.run(choosesPicture('post.choose-picture')))).toBeLessThan(1)
  await arjun.tab.run(choosesPicture('post.choose-picture', '#363'))
  await says(voice, '2 photos')

  await arjun.taps('post.way-page')
  await arjun.tab.run(choosesPicture('post.choose-page'))
  await says(voice, '2 photos', '1 page')
  await arjun.taps('post.way-write')
  await arjun.taps('post.words')
  expect(await goes('post.words', () => arjun.tab.ask('Input.insertText', { text: WORDS }))).toBeLessThan(1)
  await says(voice, `“${WORDS}”`, '2 photos', '1 page')
  await arjun.sees('post.message')
  await told('Arjun', 'has all four in it')
  expect(await arjun.tab.run(`document.querySelectorAll('.ways .dot').length`)).toBe(0)
  expect(await movesIn(arjun.tab)).toEqual([])
  // The list is out of sight by now, and this is right above the button.
  // A number stays with its word.
  await arjun.sees('post.goes-along', 'You send: your voice, your words, 2\u00a0photos, 1\u00a0page')
  expect(await arjun.tab.run(BEFORE_SEND)).toBe('post.goes-along')
  await told('Arjun', 'reads what goes right above the button')

  // With a keyboard, which doesn't lose its place.
  await arjun.tab.run(
    `[...document.querySelectorAll('[data-step="post.take-out"]')].find((one) => one.ariaLabel === 'Take out: 2 photos').focus({ preventScroll: true }); scrollTo(0, 120)`,
  )
  const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }
  const presses = async () => {
    await arjun.tab.ask('Input.dispatchKeyEvent', { type: 'keyDown', ...enter })
    await arjun.tab.ask('Input.dispatchKeyEvent', { type: 'keyUp', ...enter })
  }
  expect(await goes('post.way-say', presses)).toBeLessThan(1)
  await says(voice, `“${WORDS}”`, '1 page')
  expect(await arjun.tab.run('document.activeElement.dataset.step')).toBe('post.how')
  // At the very top the page can't go along, so what is below comes up at once, and nothing moves later.
  await arjun.tab.run('scrollTo(0, 0)')
  await arjun.tab.run(`document.querySelectorAll('[data-step="post.take-out"]')[2].click()`)
  await rests()
  await says(voice, `“${WORDS}”`)
  expect(await movesIn(arjun.tab)).toEqual([])
  await arjun.sees('post.message')
  await told('Arjun', 'has taken out the photos')

  // His voice and his words can't be chosen again like a photo, so taking them out asks first.
  for (const [n, asks] of ['This takes out what you said.', 'This takes out what you wrote.'].entries()) {
    // With its line right at the top, the question opens below it, where he looks.
    const at = `document.querySelectorAll('[data-step="post.in-it"]')[${String(n)}].getBoundingClientRect().top`
    await arjun.tab.run(`scrollBy(0, ${at} - 10)`)
    const before = Number(await arjun.tab.run(at))
    expect(Math.abs(before - 10)).toBeLessThan(1)
    await arjun.tab.run(`document.querySelectorAll('[data-step="post.take-out"]')[${String(n)}].click()`)
    await rests()
    expect(await arjun.tab.run(OUT_OF_SIGHT)).toEqual([])
    expect(Math.abs(Number(await arjun.tab.run(at)) - before)).toBeLessThan(1)
    await arjun.sees('post.takes-out', asks)
    if (n === 0) await told('Arjun', 'is asked before he takes out his voice')
    await says(voice, `“${WORDS}”`)
    expect(await arjun.tab.run('document.activeElement.dataset.step')).toBe('post.keep-it')
    await arjun.taps('post.keep-it')
    await says(voice, `“${WORDS}”`)
    expect(await arjun.tab.run('document.activeElement.dataset.step')).toBe('post.take-out')
  }

  // Recording again asks first.
  await arjun.taps('post.way-say')
  await arjun.taps('post.again')
  await arjun.sees('post.replaces', 'This replaces what you said.')
  await told('Arjun', 'is asked before the voice goes')
  await arjun.taps('post.keep-voice')
  expect(await arjun.tab.run('document.activeElement.dataset.step')).toBe('post.again')
  await says(voice, `“${WORDS}”`)
  await arjun.taps('post.again')
  await arjun.taps('post.yes-again')
  await says(`“${WORDS}”`)
  await arjun.sees('post.record')
  await arjun.taps('post.take-out')
  await rests()
  await arjun.taps('post.yes-out')
  await says()
  await arjun.sees('post.how', 'How?')
  await arjun.taps('post.way-write')
  await arjun.types('post.words', WORDS)
  await says(`“${WORDS}”`)
  await fitsLargeLetters(arjun)

  // A page that is loaded anew keeps nothing, as before, and says so.
  await arjun.open(`${origin}/post?circle=${circle.id}`)
  await arjun.sees('post.how', 'How?')
  expect(await list()).toEqual([])
  // Nobody gets a message when he keeps it for himself.
  await arjun.open(`${origin}/post?only=me`)
  await arjun.types('post.words', WORDS)
  await arjun.sees('post.message', 'What you keep')
  await arjun.taps('post.way-picture')
  await arjun.tab.run(choosesPicture('post.choose-picture'))
  await arjun.sees('post.goes-along', 'You keep: your words, 1\u00a0photo')
}, 180_000)

it('all four go together, and Paati gets them', async () => {
  const { origin, local, arjun, other: paati, told } = played()
  const call = local.browser()
  must(await call('signIn', { email: 'arjun@example.com', password: 'murukku-1996' }))
  const [circle] = must(await call('seeCircles', {})).items
  await arjun.open(`${origin}/post?circle=${circle?.id ?? ''}`)
  await arjun.taps('post.record')
  await arjun.sees('post.stop')
  await talks()
  await arjun.taps('post.stop')
  await arjun.sees('post.play-back')
  await arjun.taps('post.way-picture')
  await arjun.tab.run(choosesPicture('post.choose-picture'))
  await arjun.types('post.words', WORDS)
  await arjun.taps('post.way-page')
  await arjun.tab.run(choosesPicture('post.choose-page', '#663'))
  await expect.poll(() => arjun.tab.run(LIST), SOON).toHaveLength(4)
  await arjun.taps('post.send')
  await arjun.seesOneOf('post.done', 'post.agree')
  if (await arjun.isThere('post.agree')) await arjun.taps('post.agree')
  await arjun.sees('post.done')
  await arjun.taps('post.done')
  await arjun.sees('thing.play')
  const address = String(await arjun.tab.run('location.pathname'))
  await paati.open(origin + address)
  await paati.sees('thing.play')
  expect(await paati.says('thing.words')).toBe(WORDS)
  await expect.poll(() => paati.tab.run(`document.querySelectorAll('[data-step="thing.file"]').length`), SOON).toBe(2)
  await told('Kamala', 'has the voice, the words, the photo and the page')
}, 120_000)

it('it can be read in Tamil, on the smallest phone and in large letters', async () => {
  const { origin, arjun, told } = played()
  await arjun.open(`${origin}/post`)
  await arjun.sees('post.how')
  await arjun.taps('language.open')
  await arjun.sees('language.choose')
  await arjun.tab.run(TAMIL)
  await expect.poll(() => arjun.tab.run('document.documentElement.lang'), SOON).toMatch(/^ta/)
  await arjun.open(`${origin}/post`)
  await arjun.taps('post.way-picture')
  await arjun.tab.run(choosesPicture('post.choose-picture'))
  await arjun.types('post.words', WORDS)
  await expect.poll(() => arjun.tab.run(LIST), SOON).toHaveLength(2)
  expect(await arjun.says('post.how')).toMatch(/^\p{Script=Tamil}/u)
  await fitsLargeLetters(arjun)
  await arjun.holds(320, 568)
  expect(await arjun.tab.run('document.documentElement.scrollWidth')).toBe(320)
  // Only what he wrote is cut short, and no word is broken in two.
  expect(await arjun.tab.run(BROKEN)).toEqual([])
  expect(await arjun.tab.run(CUT_SHORT)).toEqual([`“${WORDS}”`])
  await arjun.sees('post.message')
  await told('Arjun', 'reads it in Tamil on the smallest phone')
  expect((await readsEverything(arjun.tab, 'main')).bad).toEqual([])
}, 60_000)
