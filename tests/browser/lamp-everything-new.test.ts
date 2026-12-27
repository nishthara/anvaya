import { expect, it, vi } from 'vitest'
import { writeTo } from '../support/letters'
import { must } from '../support/people'
import { writes } from '../support/timelines'
import { readsEverything } from './support/contrast'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp everything new')

/** How light the page is behind its words, from 0 to 255. */
const LIGHT = `Math.max(...getComputedStyle(document.body).backgroundColor.match(/\\d+/g).slice(0, 3).map(Number))`
/** An envelope is above the name on it, and doesn't lie on it. */
const ENVELOPE = `(() => {
  const card = document.querySelector('.card.sealed')
  const { height } = getComputedStyle(card, '::before')
  const above = card.firstElementChild.getBoundingClientRect().top - card.getBoundingClientRect().top
  return above >= parseFloat(height) && parseFloat(height) > 20
})()`

it('Paati has everything new on one page of the night, and a letter for her alone lies closed in the circle', async () => {
  const play = played()
  const { origin, other: paati, told } = play
  const { call, circle, paati: hers } = await arjunAndPaati(play)
  const her = must(await hers('seeProfile', {}))
  for (const text of ['The mango tree is in flower', 'It rains', 'Kuttima can cycle', 'We have a new lamp'])
    await writes(call, text, [circle])
  must(await writeTo(call, circle, her, 'Happy birthday, Paati'))

  await paati.open(`${origin}/`)
  await paati.taps('home.more')
  await paati.sees('home.new-letter')
  expect(await paati.tab.run('document.querySelectorAll(".everything-new .lines > li").length')).toBeGreaterThan(4)
  expect(await paati.tab.run(LIGHT)).toBeLessThan(40)
  await told('Kamala', 'sees everything that is new')
  await fitsLargeLetters(paati)
  expect((await readsEverything(paati.tab)).bad).toEqual([])

  await paati.open(`${origin}/circles/${circle.id}`)
  await paati.sees('circle.card')
  await paati.tab.run(`document.querySelector('.card.sealed').scrollIntoView({ block: 'center' })`)
  expect(await paati.tab.run(ENVELOPE)).toBe(true)
  await told('Kamala', 'has a closed letter in the circle')
  await fitsLargeLetters(paati)
  const { words, bad } = await readsEverything(paati.tab)
  expect(words).toContain('Only for you')
  expect(words).not.toContain('Happy birthday')
  expect(bad).toEqual([])
}, 120_000)
