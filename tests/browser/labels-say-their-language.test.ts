import { expect, it, vi } from 'vitest'
import { ask, must, QUESTION } from '../support/people'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

// Before it is built, because nobody has checked Tamil yet.
vi.stubEnv('UNCHECKED_LANGUAGES', 'yes')
const played = playsWithTwoPhones('labels')

const TAMIL = `document.querySelector('[data-step="language.choose"][lang="ta-IN"]').click()`
/** What a screen reader takes for the language of each label. */
const LABELS = `['delete.name', 'delete.password'].map((step) => {
  const label = document.querySelector('[data-step="' + step + '"]').closest('label').querySelector('span')
  return label.closest('[lang]').lang
})`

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
