import { expect, it, vi } from 'vitest'
import { ask, must, QUESTION } from '../support/people'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

// As in a release, where Tamil is offered.
vi.stubEnv('UNCHECKED_LANGUAGES', '')
const played = playsWithTwoPhones('labels')

const TAMIL = `document.querySelector('[data-step="language.choose"][lang="ta-IN"]').click()`
/** What a screen reader takes for the language of each label. */
const LABELS = `['delete.name', 'delete.password'].map((step) => {
  const label = document.querySelector('[data-step="' + step + '"]').closest('label').querySelector('span')
  return label.closest('[lang]').lang
})`

it('The first page fits a small phone in Tamil, whose words are longer', async () => {
  const { origin, other } = played()
  await other.open(`${origin}/`)
  // Its title takes the focus once the page is there, and that closes the list.
  await other.sees('sign-in.go')
  await other.taps('language.open')
  await other.sees('language.choose')
  await other.tab.run(TAMIL)
  await expect.poll(() => other.tab.run('document.documentElement.lang'), { timeout: 10_000 }).toMatch(/^ta/)
  await other.sees('sign-in.go')
  await fitsLargeLetters(other)
}, 60_000)

it('A label that only a person translates says that it is English, on a page in Tamil', async () => {
  const play = played()
  const { origin, arjun } = play
  const { call, circle, paati } = await arjunAndPaati(play)
  // With something in it, both fields are there.
  const { id: tellerId } = must(await paati('seeProfile', {}))
  must(await ask(call, { circleId: circle.id, tellerId, question: QUESTION, withoutJoining: false }))
  await arjun.open(`${origin}/circles/${circle.id}/delete`)
  await arjun.sees('delete.password')
  await arjun.taps('language.open')
  await arjun.sees('language.choose')
  await arjun.tab.run(TAMIL)
  await expect.poll(() => arjun.tab.run('document.documentElement.lang'), { timeout: 10_000 }).toMatch(/^ta/)
  expect(await arjun.tab.run(LABELS)).toEqual(['en-IN', 'en-IN'])
}, 120_000)
