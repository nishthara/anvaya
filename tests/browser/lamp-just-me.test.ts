import { expect, it, vi } from 'vitest'
import { newPerson, PASSWORD } from '../support/circles'
import { must } from '../support/people'
import { createPost, writes } from '../support/timelines'
import { readsEverything } from './support/contrast'
import { arjunAndPaati, fitsLargeLetters, signsInWith } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp just me')

/** Each hill of home, from the first on, and who leads where. */
const HILLS = `[...document.querySelectorAll('.hills > .hill')].map((one) => one.getAttribute('href').split('/')[1])`
/** The colour that a part of the page has from edge to edge. */
const fieldOf = (part: string) => `getComputedStyle(document.querySelector('${part}')).borderImageSource`
const COLOUR_OF_THE_HILL = `(() => {
  const probe = document.createElement('i')
  probe.style.borderImageSource = 'linear-gradient(var(--plum), var(--plum))'
  document.body.append(probe)
  return getComputedStyle(probe).borderImageSource
})()`

it('Arjun stands on the first hill of home, and it leads to what only Arjun sees', async () => {
  const play = played()
  const { origin, local, arjun, other, told } = play
  const { call, circle } = await arjunAndPaati(play)
  await writes(call, 'The mango tree is in flower', [circle])
  must(await createPost(call, { text: 'I miss the rain at home', mediaIds: [], circleIds: [] }))

  await arjun.open(`${origin}/`)
  await arjun.sees('just-me.open')
  expect(await arjun.tab.run(HILLS)).toEqual(['just-me', 'circles'])
  await arjun.tab.run(`document.querySelector('.hills').scrollIntoView({ block: 'center' })`)
  await told('Arjun', 'sees the own hill first')
  await fitsLargeLetters(arjun)
  expect((await readsEverything(arjun.tab, '.hills')).bad).toEqual([])

  await arjun.open(`${origin}/`)
  await arjun.taps('just-me.open')
  await arjun.sees('circle.card')
  await told('Arjun', 'is on the page of Just me')
  expect(await arjun.tab.run(fieldOf('.just-me > .top + .row'))).toBe(await arjun.tab.run(COLOUR_OF_THE_HILL))
  await fitsLargeLetters(arjun)
  const { words, bad } = await readsEverything(arjun.tab)
  expect(words).toContain('I miss the rain at home')
  expect(words).not.toContain('mango')
  expect(bad).toEqual([])

  // Also for somebody who is in no circle.
  await newPerson(local, 'Kamala')
  await other.tab.ask('Network.clearBrowserCookies')
  await signsInWith(other, origin, 'kamala@example.com', PASSWORD)
  expect(await other.tab.run(HILLS)).toEqual(['just-me'])
  await told('Kamala', 'has a hill, and no circle yet')
}, 120_000)
